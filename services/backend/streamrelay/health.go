package streamrelay

import "time"

// Health describes how well a source has been delivering lately. A capture that
// keeps breaking off still produces audio, so "is there audio" alone hides it: the
// audio then has gaps or repeats itself.
type Health struct {
	// State is one of the Health* constants.
	State string `json:"state"`
	// Interruptions counts the upstream sessions that broke off in the last ten minutes.
	Interruptions int `json:"interruptions"`
	// Speed is audio produced per elapsed time: 1 is right, more means repeated and
	// less means missing audio. 0 until there is enough to measure.
	Speed float64 `json:"speed,omitempty"`
	// LastAudioAt is when the latest segment was produced.
	LastAudioAt *time.Time `json:"lastAudioAt,omitempty"`
}

const (
	HealthReady    = "ready"    // on-demand and not requested
	HealthStarting = "starting" // requested a moment ago
	HealthRunning  = "running"
	HealthUnstable = "unstable" // audio arrives, but with gaps or repetitions
	HealthSilent   = "silent"   // requested, but no audio arrives
)

const (
	interruptionWindow = 10 * time.Minute
	// A single reconnect is normal for a live source.
	unstableInterruptions = 3

	speedWindow = 5 * time.Minute
	// A capture starts with a burst: the segments behind the live edge arrive at once.
	speedWarmup     = 30 * time.Second
	speedMinMeasure = 2 * time.Minute
	speedMin        = 0.8
	speedMax        = 1.25

	startingFor = 30 * time.Second
)

// activate marks the start of a period in which the source should deliver audio.
func (s *source) activate(now time.Time) {
	s.Lock()
	if s.activeSince.IsZero() {
		s.activeSince = now
	}
	s.Unlock()
}

// deactivateLocked forgets the period; the next one is judged on its own.
func (s *source) deactivateLocked() {
	s.activeSince = time.Time{}
	s.interrupted, s.produced = nil, nil
}

func (s *source) noteInterruption(now time.Time) {
	s.Lock()
	s.interrupted = append(since(s.interrupted, now.Add(-interruptionWindow)), now)
	s.Unlock()
}

// since drops the times before start from an ascending list.
func since(times []time.Time, start time.Time) []time.Time {
	i := 0
	for i < len(times) && times[i].Before(start) {
		i++
	}
	return times[i:]
}

// healthLocked needs at least a read lock and must not change the source.
func (s *source) healthLocked(now time.Time) Health {
	if s.activeSince.IsZero() {
		return Health{State: HealthReady}
	}
	h := Health{Interruptions: len(since(s.interrupted, now.Add(-interruptionWindow)))}
	if !s.lastSegment.IsZero() {
		at := s.lastSegment.UTC()
		h.LastAudioAt = &at
	}
	start := s.activeSince.Add(speedWarmup)
	if earliest := now.Add(-speedWindow); start.Before(earliest) {
		start = earliest
	}
	if elapsed := now.Sub(start); elapsed >= speedMinMeasure {
		audio := time.Duration(len(since(s.produced, start))*s.segSeconds) * time.Second
		h.Speed = float64(int(audio.Seconds()/elapsed.Seconds()*100+.5)) / 100
	}
	switch fresh := time.Duration(2*s.segSeconds+10) * time.Second; {
	case !s.lastSegment.After(s.activeSince) && now.Sub(s.activeSince) < startingFor:
		h.State = HealthStarting
	case now.Sub(s.lastSegment) >= fresh:
		h.State = HealthSilent
	case h.Interruptions >= unstableInterruptions, h.Speed > 0 && (h.Speed < speedMin || h.Speed > speedMax):
		h.State = HealthUnstable
	default:
		h.State = HealthRunning
	}
	return h
}

func (s *source) health() Health {
	s.RLock()
	defer s.RUnlock()
	return s.healthLocked(time.Now())
}
