package server

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/provider"
)

func (a *App) playVoiceSample(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	id, err := uuid.Parse(c.Param("sample"))
	if err != nil {
		c.Status(400)
		return
	}
	var encrypted []byte
	err = a.DB.QueryRowContext(c, `SELECT audio FROM transcription_voiceprints WHERE speaker_id=$1 AND (organization_id=$2 OR organization_id IS NULL) AND scope=$3 AND (owner_id=$4 OR (scope<>'personal' AND profile_id IS NOT NULL)) AND audio IS NOT NULL AND created_at>now()-$5::int*interval '1 day'`, id, v.org, v.scope, v.user, v.policy.Platform.Days).Scan(&encrypted)
	if err != nil {
		c.Status(404)
		return
	}
	wav, err := a.Secrets.Decrypt(encrypted)
	if err != nil {
		c.Status(500)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Data(200, "audio/wav", []byte(wav))
}

// Read only standard standalone audio containers from stdin. No playlists,
// external protocols or user-supplied filenames reach FFmpeg.
func voiceWAV(ctx context.Context, r io.Reader) ([]byte, error) {
	cmd := exec.CommandContext(ctx, "ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "pipe", "-format_whitelist", "wav,mp3,flac,ogg,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,aac", "-i", "pipe:0", "-vn", "-t", "600", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1")
	cmd.Stdin = r
	pcm, err := cmd.Output()
	if err != nil || len(pcm) < 32000 {
		return nil, fmt.Errorf("invalid audio")
	}
	header := liveStreamWAVHeader()
	binary.LittleEndian.PutUint32(header[4:], uint32(len(pcm)+36))
	binary.LittleEndian.PutUint32(header[40:], uint32(len(pcm)))
	return append(header, pcm...), nil
}

func (a *App) addVoiceSample(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	if !v.policy.Platform.Storage {
		c.Status(403)
		return
	}
	profile, err := uuid.Parse(c.Param("profile"))
	if err != nil {
		c.Status(400)
		return
	}
	var allowed bool
	err = a.DB.QueryRowContext(c, `SELECT EXISTS(SELECT 1 FROM speaker_profiles WHERE id=$1 AND organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END) AND scope=$3 AND (owner_id=$4 OR scope<>'personal') AND NOT demo)`, profile, v.org, v.scope, v.user).Scan(&allowed)
	if err != nil || !allowed {
		c.Status(404)
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 25<<20)
	file, _, err := c.Request.FormFile("audio")
	if err != nil {
		writeError(c, 400, fmt.Errorf("invalid recording (maximum 25 MB)"))
		return
	}
	defer file.Close()
	ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Minute)
	defer cancel()
	wav, err := voiceWAV(ctx, file)
	if err != nil || len(wav)-44 < v.policy.Platform.Minimum*32000 {
		writeError(c, 422, fmt.Errorf("use a valid recording with at least %d seconds of speech", v.policy.Platform.Minimum))
		return
	}
	endpointID, err := a.resolveTranscriptionEndpoint(ctx, v.user, v.org, c.PostForm("endpointId"), "diarization")
	if err != nil {
		c.Status(403)
		return
	}
	endpoint, err := a.providerEndpoint(ctx, endpointID)
	if err != nil || endpoint.ProviderType != "pyannote" {
		writeError(c, 400, fmt.Errorf("select a Pyannote endpoint"))
		return
	}
	turns, err := provider.DiarizeVoiceSample(ctx, endpoint, wav)
	if err != nil {
		writeError(c, 502, fmt.Errorf("Pyannote could not process the sample"))
		return
	}
	var sample provider.DiarizationSegment
	var seconds float64
	for _, turn := range turns {
		if turn.Speaker != turns[0].Speaker {
			writeError(c, 422, fmt.Errorf("please use a recording of one person"))
			return
		}
		seconds += turn.End - turn.Start
		if len(turn.Voiceprint) > 0 {
			sample = turn
		}
	}
	if seconds < float64(v.policy.Platform.Minimum) || len(sample.Voiceprint) < 16 || len(sample.Voiceprint) > 4096 || sample.VoiceModel == "" || !bytes.HasPrefix(sample.Clip, []byte("RIFF")) || len(sample.Clip) > 400000 {
		writeError(c, 422, fmt.Errorf("no clean sample with enough speech"))
		return
	}
	data, err := json.Marshal(sample.Voiceprint)
	if err != nil {
		c.Status(422)
		return
	}
	encrypted, err := a.Secrets.Encrypt(string(data))
	if err != nil {
		c.Status(500)
		return
	}
	audio, err := a.Secrets.Encrypt(string(sample.Clip))
	if err != nil {
		c.Status(500)
		return
	}
	result, err := a.DB.ExecContext(ctx, `INSERT INTO transcription_voiceprints(profile_id,organization_id,scope,owner_id,library_name,model,ciphertext,audio,seconds,quality)
 SELECT id,CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END,scope,$4,name,$5,$6,$7,$8,$9 FROM speaker_profiles WHERE id=$1 AND organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END) AND scope=$3 AND (owner_id=$4 OR scope<>'personal') AND NOT demo`, profile, v.org, v.scope, v.user, sample.VoiceModel, encrypted, audio, seconds, sample.Quality)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	if n, _ := result.RowsAffected(); n != 1 {
		c.Status(409)
		return
	}
	c.Status(204)
}
