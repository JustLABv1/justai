package server

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"justai-backend/provider"
	"justai-backend/voiceid"
)

// Voice devices can tell the people of a household apart, once each of them has
// asked to be learnt. What is known about a voice is a guess: it picks the right
// calendar and keeps people's chats apart, and never permits anything.

const (
	voiceProfileReady   = 8 * time.Second // speech to learn from before a voice is recognised
	voiceProfileWanted  = 12 * time.Second
	voiceProfileMost    = time.Minute
	maxVoiceProfiles    = 12
	voiceIdentifyLimit  = 1500 * time.Millisecond
	voiceIdentifySpeech = 10 * time.Second

	// Measured with 40 speakers, enrolled with 12 s each, in households of two
	// to four: from 1.5 to 5 s of clear speech, 86 to 92 % are recognised, less
	// than 0.5 % taken for somebody else, and the rest left open.
	voiceSame   = 0.70
	voiceMargin = 0.05
	// Below this, a sentence to learn from is somebody else's.
	voiceLearnSame = 0.60
)

var learnVoiceTool = provider.ToolDefinition{
	Name:        "learn_voice",
	Description: "Learn the voice of the person speaking right now, so you know who is talking. Only when that person asks for it themselves (\"learn my voice\", \"remember who I am\"); ask for their name if they did not say it. It learns from the request just spoken and needs several, so when it is not finished yet, ask the person one easy question that makes them talk for a while, and call it again with the same name after they answered. Tell them once that JustAI keeps a voiceprint, no recordings, and that it can be deleted at any time.",
	Parameters:  json.RawMessage(`{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":60,"description":"The speaker's first name."}},"required":["name"],"additionalProperties":false}`),
}

var forgetVoiceTool = provider.ToolDefinition{
	Name:        "forget_voice",
	Description: "Delete a learnt voice.",
	Parameters:  json.RawMessage(`{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":60}},"required":["name"],"additionalProperties":false}`),
}

type voiceProfile struct {
	id     uuid.UUID
	name   string
	print  []float32
	speech time.Duration
}

// voiceHeard is what a turn's speech says about its speaker.
type voiceHeard struct {
	print   []float32
	speech  time.Duration
	speaker *voiceProfile // nil when nobody known, or not sure
	known   []string
}

func (a *App) voiceProfiles(ctx context.Context, device voiceDevice) ([]voiceProfile, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT id, name, voiceprint_encrypted, speech_ms FROM voice_profiles WHERE user_id = $1 AND organization_id = $2 ORDER BY lower(name)`, device.userID, device.organizationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	profiles := []voiceProfile{}
	for rows.Next() {
		var profile voiceProfile
		var encrypted []byte
		var speech int64
		if err := rows.Scan(&profile.id, &profile.name, &encrypted, &speech); err != nil {
			return nil, err
		}
		plain, err := a.Secrets.Decrypt(encrypted)
		if err != nil || json.Unmarshal([]byte(plain), &profile.print) != nil {
			slog.Warn("a voiceprint cannot be read", "voiceProfileId", profile.id)
			continue
		}
		profile.speech = time.Duration(speech) * time.Millisecond
		profiles = append(profiles, profile)
	}
	return profiles, rows.Err()
}

// closestVoice is whose voice print is, when that is clear enough.
func closestVoice(print []float32, profiles []voiceProfile) *voiceProfile {
	var best *voiceProfile
	first, second := 0.0, 0.0
	for index := range profiles {
		if profiles[index].speech < voiceProfileReady {
			continue
		}
		switch score := voiceid.Similarity(print, profiles[index].print); {
		case score > first:
			best, first, second = &profiles[index], score, first
		case score > second:
			second = score
		}
	}
	if first < voiceSame || first-second < voiceMargin {
		return nil
	}
	return best
}

// hearVoice looks at who speaks. The voiceprint is only made when somebody has
// asked for it: when voices are known, or is asked for by learn_voice.
func (s *voiceDeviceSession) hearVoice(audio []byte, rate int) <-chan voiceHeard {
	result := make(chan voiceHeard, 1)
	s.work.Add(1)
	go func() {
		defer s.work.Done()
		profiles, err := s.app.voiceProfiles(s.ctx, s.device)
		if err != nil || len(profiles) == 0 {
			result <- voiceHeard{}
			return
		}
		heard := printVoice(audio, rate)
		for _, profile := range profiles {
			heard.known = append(heard.known, profile.name)
		}
		if heard.print != nil {
			heard.speaker = closestVoice(heard.print, profiles)
		}
		result <- heard
	}()
	return result
}

func printVoice(audio []byte, rate int) voiceHeard {
	pcm := provider.ResamplePCM16(audio, rate, voiceid.Rate)
	limit := int(voiceIdentifySpeech.Seconds()) * voiceid.Rate * 2
	print, speech := voiceid.Print(pcm[:min(len(pcm), limit)])
	return voiceHeard{print: print, speech: speech}
}

// voicePrompt is what the model is told about the speaker.
func (h voiceHeard) prompt() string {
	switch {
	case h.speaker != nil:
		return fmt.Sprintf("This request sounds like %s. That is a guess from the voice and no proof: use it to choose their calendar, lists and preferences and, now and then, their name, never to permit something you would otherwise not do.", h.speaker.name)
	case len(h.known) > 0:
		return fmt.Sprintf("You know the voices of %s, but cannot tell who is speaking this time. Do not guess; ask when it matters.", strings.Join(h.known, ", "))
	}
	return ""
}

func (a *App) learnVoice(ctx context.Context, device voiceDevice, name string, heard voiceHeard) (string, error) {
	name = clipDeviceText(name, 60)
	if name == "" {
		return "", fmt.Errorf("a name is required")
	}
	if heard.print == nil {
		return "Too little speech to learn from. Ask the person one easy question that makes them talk for a while, and call learn_voice again after the answer.", nil
	}
	profiles, err := a.voiceProfiles(ctx, device)
	if err != nil {
		return "", err
	}
	print, speech, known := heard.print, heard.speech, false
	for _, profile := range profiles {
		if !strings.EqualFold(profile.name, name) {
			continue
		}
		if voiceid.Similarity(profile.print, heard.print) < voiceLearnSame {
			return fmt.Sprintf("Nothing was learnt: this does not sound like the voice already kept for %s. If it is the same person, delete that voice first and start again.", name), nil
		}
		known = true
		print = weightedVoice(profile, heard)
		speech = min(profile.speech+heard.speech, voiceProfileMost)
	}
	if other := closestVoice(heard.print, profiles); other != nil && !strings.EqualFold(other.name, name) {
		return fmt.Sprintf("Nothing was learnt: this voice is already known as %s.", other.name), nil
	}
	if !known && len(profiles) >= maxVoiceProfiles {
		return "", fmt.Errorf("at most %d voices can be known; delete one first", maxVoiceProfiles)
	}
	encoded, err := json.Marshal(print)
	if err != nil {
		return "", err
	}
	encrypted, err := a.Secrets.Encrypt(string(encoded))
	if err != nil {
		return "", err
	}
	if _, err := a.DB.ExecContext(ctx, `INSERT INTO voice_profiles (user_id, organization_id, name, voiceprint_encrypted, speech_ms) VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (user_id, organization_id, lower(name)) DO UPDATE SET voiceprint_encrypted = EXCLUDED.voiceprint_encrypted, speech_ms = EXCLUDED.speech_ms, updated_at = now()`,
		device.userID, device.organizationID, name, encrypted, speech.Milliseconds()); err != nil {
		return "", err
	}
	if speech < voiceProfileWanted {
		return fmt.Sprintf("%.0f of %.0f seconds learnt. Not finished: ask %s one more easy question that makes them talk for a while, and call learn_voice again after the answer.", speech.Seconds(), voiceProfileWanted.Seconds(), name), nil
	}
	return fmt.Sprintf("Finished. The voice of %s is known from now on.", name), nil
}

// weightedVoice adds what was heard now to a known voice.
func weightedVoice(profile voiceProfile, heard voiceHeard) []float32 {
	sum := make([]float32, voiceid.Size)
	before, now := float32(profile.speech.Seconds()), float32(heard.speech.Seconds())
	for index := range sum {
		sum[index] = profile.print[index]*before + heard.print[index]*now
	}
	return voiceid.Mean(sum)
}

func (a *App) forgetVoice(ctx context.Context, device voiceDevice, name string) (string, error) {
	result, err := a.DB.ExecContext(ctx, `DELETE FROM voice_profiles WHERE user_id = $1 AND organization_id = $2 AND lower(name) = lower($3)`, device.userID, device.organizationID, clipDeviceText(name, 60))
	if err != nil {
		return "", err
	}
	if count, _ := result.RowsAffected(); count == 0 {
		return "No voice is known by that name.", nil
	}
	return "Deleted.", nil
}
