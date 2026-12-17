package server

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
	"justai-backend/provider"
	"justai-backend/streamrelay"
)

// The Bundestag publishes every plenary speech as its own recording. Each has
// exactly one announced speaker, which makes them clean enrolment material.
const (
	bundestagSpeechFeed      = "https://webtv.bundestag.de/player/macros/bttv/podcast/audio/plenar.xml"
	bundestagImportSource    = "bundestag-mediathek"
	bundestagMinSpeech       = 45 * time.Second
	bundestagMaxAnalysis     = 10 * time.Minute
	calibrationMinPeople     = 10
	bundestagImportMax       = 500
	calibrationMinSamples    = 30
	bundestagSamplesPerVoice = 5
	// The announced speaker must hold most of the speech; the rest is the chair
	// and interjections.
	bundestagDominantShare = 0.6
)

type bundestagSpeech struct {
	ID       string
	Name     string
	Role     string
	Party    string
	URL      string
	Duration time.Duration
	Title    string
}

var bundestagSpeechTitle = regexp.MustCompile(`^Redebeitrag von (.+?) \(([^()]*)\) am `)

var bundestagParties = map[string]bool{"SPD": true, "AfD": true, "CDU/CSU": true, "B90/Grüne": true, "Die Linke": true, "BSW": true, "FDP": true, "fraktionslos": true, "SSW": true}

// splitBundestagRole reads "Bundestagsvizepräsidentin/CDU/CSU", "SPD" or
// "Bundesministerin der Justiz/" into a role and a party.
func splitBundestagRole(extra string) (role, party string) {
	extra = strings.TrimSpace(extra)
	if bundestagParties[extra] {
		return "", extra
	}
	if i := strings.Index(extra, "/"); i >= 0 {
		return strings.TrimSpace(extra[:i]), strings.TrimSpace(extra[i+1:])
	}
	return extra, ""
}

func parseFeedDuration(value string) time.Duration {
	var total time.Duration
	for _, part := range strings.Split(strings.TrimSpace(value), ":") {
		n, err := strconv.Atoi(part)
		if err != nil {
			return 0
		}
		total = total*60 + time.Duration(n)
	}
	return total * time.Second
}

func parseBundestagFeed(r io.Reader) ([]bundestagSpeech, string, error) {
	var feed struct {
		Channel struct {
			Links []struct {
				Rel  string `xml:"rel,attr"`
				Href string `xml:"href,attr"`
			} `xml:"http://www.w3.org/2005/Atom link"`
			Items []struct {
				Title     string `xml:"title"`
				Duration  string `xml:"http://www.itunes.com/dtds/podcast-1.0.dtd duration"`
				Enclosure struct {
					URL string `xml:"url,attr"`
				} `xml:"enclosure"`
			} `xml:"item"`
		} `xml:"channel"`
	}
	if err := xml.NewDecoder(io.LimitReader(r, 8<<20)).Decode(&feed); err != nil {
		return nil, "", err
	}
	var speeches []bundestagSpeech
	for _, item := range feed.Channel.Items {
		match := bundestagSpeechTitle.FindStringSubmatch(strings.TrimSpace(item.Title))
		if match == nil || !strings.HasPrefix(item.Enclosure.URL, "https://") {
			continue
		}
		// …/7670074/7670074_mp3_128kb_stereo_de_128.mp3: the folder is the speech.
		parts := strings.Split(item.Enclosure.URL, "/")
		if len(parts) < 2 {
			continue
		}
		role, party := splitBundestagRole(match[2])
		speeches = append(speeches, bundestagSpeech{
			ID:       parts[len(parts)-2],
			Name:     strings.TrimSpace(match[1]),
			Role:     role,
			Party:    party,
			URL:      item.Enclosure.URL,
			Duration: parseFeedDuration(item.Duration),
			Title:    item.Title,
		})
	}
	next := ""
	for _, link := range feed.Channel.Links {
		if link.Rel == "next" {
			next = link.Href
		}
	}
	return speeches, next, nil
}

// bundestagFeedPages is how many feed pages to read for limit new speeches
// after seen ones: about one in three speeches is skipped or capped.
func bundestagFeedPages(seen, limit int) int {
	return min(max(6, (seen+limit*3)/50+2), 80)
}

func fetchBundestagSpeeches(ctx context.Context, client *http.Client, pages int) ([]bundestagSpeech, error) {
	var all []bundestagSpeech
	url := bundestagSpeechFeed
	for page := 0; page < pages && url != ""; page++ {
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return nil, err
		}
		response, err := client.Do(request)
		if err != nil {
			return nil, err
		}
		if response.StatusCode != http.StatusOK {
			response.Body.Close()
			return nil, fmt.Errorf("speech feed returned %s", response.Status)
		}
		speeches, next, err := parseBundestagFeed(response.Body)
		response.Body.Close()
		if err != nil {
			return nil, err
		}
		all = append(all, speeches...)
		url = next
	}
	return all, nil
}

// dominantVoice returns the label that speaks most, its share of all speech,
// its seconds, and the turn carrying its voiceprint.
func dominantVoice(turns []provider.DiarizationSegment) (provider.DiarizationSegment, float64, float64) {
	seconds := map[string]float64{}
	var total float64
	for _, t := range turns {
		if t.End > t.Start {
			seconds[t.Speaker] += t.End - t.Start
			total += t.End - t.Start
		}
	}
	best := ""
	for label, s := range seconds {
		if best == "" || s > seconds[best] || (s == seconds[best] && label < best) {
			best = label
		}
	}
	if best == "" || total == 0 {
		return provider.DiarizationSegment{}, 0, 0
	}
	var voice provider.DiarizationSegment
	for _, t := range turns {
		if t.Speaker == best && len(t.Voiceprint) > 0 {
			voice = t
			break
		}
	}
	voice.Speaker = best
	return voice, seconds[best] / total, seconds[best]
}

type voiceImportRun struct {
	Running  bool   `json:"running"`
	Total    int    `json:"total"`
	Done     int    `json:"done"`
	Current  string `json:"current,omitempty"`
	Error    string `json:"error,omitempty"`
	Canceled bool   `json:"canceled,omitempty"`
	// Scheduled runs were started by the nightly import, not by an admin.
	Scheduled bool      `json:"scheduled,omitempty"`
	Started   time.Time `json:"started"`
	Finished  time.Time `json:"finished,omitempty"`
}

// The Bundestag library belongs to the platform, so one import runs at a time
// for everyone.
var voiceImport *voiceImportRun          // guarded by voiceImportsMu
var cancelVoiceImport context.CancelFunc // guarded by voiceImportsMu
var voiceImportsMu sync.Mutex

// importBundestagVoices analyses up to limit speeches that were not looked at
// yet and stores the announced speaker's voice in the Bundestag library.
func (a *App) importBundestagVoices(ctx context.Context, user uuid.UUID, endpoint provider.Endpoint, limit int, progress func(done, total int, current string)) error {
	// The feed lists the newest speeches first, 50 per page: read deep enough
	// to find limit new ones past those analysed before.
	var seen int
	if err := a.DB.QueryRowContext(ctx, `SELECT count(*) FROM speaker_imports WHERE source=$1`, bundestagImportSource).Scan(&seen); err != nil {
		return err
	}
	speeches, err := fetchBundestagSpeeches(ctx, provider.SafeHTTPClient(30*time.Second, false), bundestagFeedPages(seen, limit))
	if err != nil {
		return err
	}
	// Speakers heard several times come first: several samples make a profile
	// that recognises its speaker more reliably than one.
	heard := map[string]int{}
	for _, s := range speeches {
		if s.Duration >= bundestagMinSpeech {
			heard[strings.ToLower(s.Name)]++
		}
	}
	sort.SliceStable(speeches, func(i, j int) bool {
		return heard[strings.ToLower(speeches[i].Name)] > heard[strings.ToLower(speeches[j].Name)]
	})
	// Count samples a person has and will get in this run, so nobody passes
	// the cap however often they spoke.
	planned := map[string]int{}
	var todo []bundestagSpeech
	for _, s := range speeches {
		if len(todo) >= limit {
			break
		}
		if s.Duration < bundestagMinSpeech {
			continue
		}
		key := strings.ToLower(s.Name)
		if _, counted := planned[key]; !counted {
			var stored int
			if err := a.DB.QueryRowContext(ctx, `SELECT count(*) FROM transcription_voiceprints v JOIN speaker_profiles p ON p.id=v.profile_id
 WHERE p.organization_id IS NULL AND p.scope='bundestag' AND lower(p.name)=$1 AND v.ciphertext IS NOT NULL`, key).Scan(&stored); err != nil {
				return err
			}
			planned[key] = stored
		}
		if planned[key] >= bundestagSamplesPerVoice {
			continue
		}
		var seen bool
		if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM speaker_imports WHERE source=$1 AND media_id=$2 AND status<>'failed')`, bundestagImportSource, s.ID).Scan(&seen); err != nil {
			return err
		}
		if !seen {
			planned[key]++
			todo = append(todo, s)
		}
	}
	for i, s := range todo {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		progress(i, len(todo), s.Name)
		status, detail, profile, score := a.importBundestagSpeech(ctx, user, endpoint, s)
		if ctx.Err() != nil {
			// Canceled mid-speech: leave it for the next run.
			return ctx.Err()
		}
		if status == "failed" {
			slog.Warn("bundestag speech import failed", "mediaId", s.ID, "error", detail)
		}
		if _, err := a.DB.ExecContext(ctx, `INSERT INTO speaker_imports(source,media_id,name,profile_id,status,detail,score) VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT (source,media_id) DO UPDATE SET status=EXCLUDED.status,detail=EXCLUDED.detail,profile_id=EXCLUDED.profile_id,score=EXCLUDED.score,created_at=now()`,
			bundestagImportSource, s.ID, s.Name, profile, status, detail, score); err != nil {
			return err
		}
	}
	progress(len(todo), len(todo), "")
	return nil
}

// diarizeBundestagSpeech has Pyannote analyse the start of a speech. Where the
// CDN cannot be reached from here, a stream relay that offers the Mediathek
// fetches the speech and Pyannote gets the audio itself instead of its URL.
func (a *App) diarizeBundestagSpeech(ctx context.Context, endpoint provider.Endpoint, mediaURL string) ([]provider.DiarizationSegment, error) {
	wav, offered, err := fetchRelayMedia(ctx, mediaURL, int(bundestagMaxAnalysis.Seconds()))
	if err != nil {
		return nil, err
	}
	if offered {
		return provider.DiarizeVoiceSample(ctx, endpoint, wav)
	}
	return provider.DiarizeMediaExcerpt(ctx, endpoint, mediaURL, "de", true, true, bundestagMaxAnalysis.Seconds())
}

// fetchRelayMedia is replaced in tests.
var fetchRelayMedia = streamrelay.FetchMedia

func (a *App) importBundestagSpeech(ctx context.Context, user uuid.UUID, endpoint provider.Endpoint, s bundestagSpeech) (status, detail string, profile *uuid.UUID, score *float64) {
	// Feed durations are not always right; a voice sample never needs more
	// than the start of a speech.
	turns, err := a.diarizeBundestagSpeech(ctx, endpoint, s.URL)
	if err != nil {
		return "failed", err.Error(), nil, nil
	}
	voice, share, seconds := dominantVoice(turns)
	switch {
	case share < bundestagDominantShare:
		return "skipped", fmt.Sprintf("no dominant voice (%.0f%%)", share*100), nil, nil
	case len(voice.Voiceprint) < 16 || voice.VoiceModel == "":
		return "skipped", "no clean excerpt for a voiceprint", nil, nil
	}
	// The nightly run has no owner when the admin who set it up is gone.
	owner := uuid.NullUUID{UUID: user, Valid: user != uuid.Nil}
	details, _ := json.Marshal(speakerDetails{Role: s.Role, Organization: s.Party, Tags: "Bundestag"})
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return "failed", err.Error(), nil, nil
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, `INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES(NULL,$1,'bundestag',$2,$3) ON CONFLICT DO NOTHING`, owner, s.Name, string(details)); err != nil {
		return "failed", err.Error(), nil, nil
	}
	var id uuid.UUID
	var name string
	if err = tx.QueryRowContext(ctx, `SELECT id,name FROM speaker_profiles WHERE organization_id IS NULL AND scope='bundestag' AND lower(name)=lower($1) AND NOT demo`, s.Name).Scan(&id, &name); err != nil {
		return "failed", err.Error(), nil, nil
	}
	vector, _ := json.Marshal(voice.Voiceprint)
	sealed, err := a.Secrets.Encrypt(string(vector))
	if err != nil {
		return "failed", err.Error(), nil, nil
	}
	var audio []byte
	if len(voice.Clip) > 44 && len(voice.Clip) <= 400000 {
		if audio, err = a.Secrets.Encrypt(string(voice.Clip)); err != nil {
			return "failed", err.Error(), nil, nil
		}
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO transcription_voiceprints(model,ciphertext,library_name,scope,owner_id,organization_id,profile_id,audio,seconds,quality)
 VALUES($1,$2,$3,'bundestag',$4,NULL,$5,$6,$7,$8)`, voice.VoiceModel, sealed, name, owner, id, audio, seconds, voice.Quality); err != nil {
		return "failed", err.Error(), nil, nil
	}
	if err = tx.Commit(); err != nil {
		return "failed", err.Error(), nil, nil
	}
	return "imported", fmt.Sprintf("%.0f s, %.0f%% of the speech", seconds, share*100), &id, nil
}

func (a *App) bundestagVoiceImport(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	p, err := a.voicePolicy(c, org, uuid.Nil)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	if !principal.PlatformAdmin || !p.Platform.Storage {
		c.Status(403)
		return
	}
	voiceImportsMu.Lock()
	defer voiceImportsMu.Unlock()
	var run voiceImportRun
	if voiceImport != nil {
		run = *voiceImport
	}
	if c.Request.Method == "DELETE" {
		if run.Running && cancelVoiceImport != nil {
			cancelVoiceImport()
		}
		c.Status(204)
		return
	}
	if c.Request.Method == "GET" {
		rows, err := a.DB.QueryContext(c, `SELECT status,count(*) FROM speaker_imports WHERE source=$1 GROUP BY status`, bundestagImportSource)
		if err != nil {
			writeError(c, 500, err)
			return
		}
		defer rows.Close()
		counts := map[string]int{}
		for rows.Next() {
			var status string
			var n int
			if err := rows.Scan(&status, &n); err != nil {
				writeError(c, 500, err)
				return
			}
			counts[status] = n
		}
		schedule, err := a.voiceImportSchedule(c)
		if err != nil {
			writeError(c, 500, err)
			return
		}
		c.JSON(200, gin.H{"run": run, "counts": counts, "schedule": schedule})
		return
	}
	if run.Running {
		c.JSON(409, gin.H{"run": run})
		return
	}
	var req struct {
		EndpointID uuid.UUID `json:"endpointId"`
		Limit      int       `json:"limit"`
	}
	if !decodeJSON(c, &req) {
		return
	}
	endpoint, err := a.providerEndpoint(c, req.EndpointID)
	if err != nil || endpoint.ProviderType != "pyannote" {
		writeError(c, 400, fmt.Errorf("choose a pyannote endpoint"))
		return
	}
	c.JSON(202, gin.H{"run": a.startVoiceImportLocked(principal.UserID, endpoint, req.Limit, false, nil)})
}

// startVoiceImportLocked starts an import in the background; the caller holds
// voiceImportsMu and has checked that none is running.
func (a *App) startVoiceImportLocked(user uuid.UUID, endpoint provider.Endpoint, limit int, scheduled bool, finished func(voiceImportRun)) *voiceImportRun {
	if limit < 1 {
		limit = 20
	}
	limit = min(limit, bundestagImportMax)
	state := &voiceImportRun{Running: true, Started: time.Now(), Scheduled: scheduled}
	voiceImport = state
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Hour)
	cancelVoiceImport = cancel
	go func() {
		defer cancel()
		err := a.importBundestagVoices(ctx, user, endpoint, limit, func(done, total int, current string) {
			voiceImportsMu.Lock()
			state.Done, state.Total, state.Current = done, total, current
			voiceImportsMu.Unlock()
		})
		voiceImportsMu.Lock()
		state.Running, state.Finished, state.Current = false, time.Now(), ""
		cancelVoiceImport = nil
		if errors.Is(err, context.Canceled) {
			state.Canceled = true
		} else if err != nil {
			state.Error = err.Error()
			slog.Warn("bundestag voice import stopped", "error", err)
		}
		run := *state
		voiceImportsMu.Unlock()
		if finished != nil {
			finished(run)
		}
	}()
	return state
}

// voiceCalibration measures how well the stored samples of one library tell
// people apart: every sample is matched against all others, as recognition
// would, and the scores of the same and of other people are compared.
type voiceCalibrationResult struct {
	Samples    int       `json:"samples"`
	People     int       `json:"people"`
	Genuine    []float64 `json:"genuine"`  // same person, other sample
	Impostor   []float64 `json:"impostor"` // best score of anyone else, per sample
	Correct    int       `json:"correct"`
	Wrong      int       `json:"wrong"`
	Unanswered int       `json:"unanswered"`
	Suggest    float64   `json:"suggest"`
	Automatic  float64   `json:"automatic"`
	Enough     bool      `json:"enough"`
}

func percentile(sorted []float64, q float64) float64 {
	if len(sorted) == 0 {
		return 0
	}
	i := int(q * float64(len(sorted)-1))
	return sorted[i]
}

func (a *App) calibrateVoices(ctx context.Context, org uuid.UUID, scope string, threshold float64) (voiceCalibrationResult, error) {
	var r voiceCalibrationResult
	rows, err := a.DB.QueryContext(ctx, `SELECT v.speaker_id,v.profile_id,v.model,v.ciphertext FROM transcription_voiceprints v JOIN speaker_profiles p ON p.id=v.profile_id
 WHERE p.organization_id IS NOT DISTINCT FROM (CASE WHEN p.scope='bundestag' THEN NULL ELSE $1::uuid END) AND (v.organization_id=$1 OR v.organization_id IS NULL)
 AND p.scope=$2 AND NOT p.demo AND v.ciphertext IS NOT NULL`, org, scope)
	if err != nil {
		return r, err
	}
	defer rows.Close()
	type sample struct {
		id, profile uuid.UUID
		model       string
		vector      []float64
	}
	var samples []sample
	for rows.Next() {
		var s sample
		var sealed []byte
		if err := rows.Scan(&s.id, &s.profile, &s.model, &sealed); err != nil {
			return r, err
		}
		raw, err := a.Secrets.Decrypt(sealed)
		if err != nil {
			return r, err
		}
		if json.Unmarshal([]byte(raw), &s.vector) != nil {
			continue
		}
		samples = append(samples, s)
	}
	if err := rows.Err(); err != nil {
		return r, err
	}
	people := map[uuid.UUID]bool{}
	for _, s := range samples {
		people[s.profile] = true
	}
	r.Samples, r.People = len(samples), len(people)
	for i, s := range samples {
		scores := map[string]float64{}
		sameSeen := false
		bestOther := -1.0
		for j, o := range samples {
			if i == j || o.model != s.model {
				continue
			}
			score := voiceSimilarity(s.vector, o.vector)
			key := o.profile.String()
			if score > scores[key] {
				scores[key] = score
			}
			if o.profile == s.profile {
				r.Genuine = append(r.Genuine, score)
				sameSeen = true
			} else if score > bestOther {
				bestOther = score
			}
		}
		if bestOther > -1 {
			r.Impostor = append(r.Impostor, bestOther)
		}
		if !sameSeen {
			continue // nobody to recognise this sample by
		}
		switch voiceSuggestion(scores, threshold) {
		case "":
			r.Unanswered++
		case s.profile.String():
			r.Correct++
		default:
			r.Wrong++
		}
	}
	sort.Float64s(r.Genuine)
	sort.Float64s(r.Impostor)
	r.Suggest, r.Automatic, r.Enough = proposeThresholds(r.Impostor, r.People)
	return r, nil
}

// proposeThresholds derives thresholds from the best scores against other
// people. Suggestions may reach into the impostor tail a little, since a
// person confirms them; automatic names must stay clear of it. A handful of
// people says little about strangers, so few people propose nothing and the
// proposals never fall below conservative floors.
func proposeThresholds(impostor []float64, people int) (suggest, automatic float64, enough bool) {
	if people < calibrationMinPeople || len(impostor) < calibrationMinSamples {
		return 0, 0, false
	}
	suggest = max(percentile(impostor, 0.95), 0.6)
	automatic = min(max(impostor[len(impostor)-1]+0.03, suggest+0.1, 0.8), 0.99)
	return suggest, automatic, true
}

func (a *App) voiceCalibration(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	org, _ := middleware.GetOrganizationID(c)
	p, err := a.voicePolicy(c, org, uuid.Nil)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	scope := c.DefaultQuery("scope", "bundestag")
	r, err := a.calibrateVoices(c, org, scope, p.Platform.Suggest)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, r)
}
