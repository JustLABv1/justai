package streamrelay

// Minimal MPEG-TS reading: just enough to learn which stretch of audio a segment
// carries, so a segment whose audio was already fed to the decoder is not decoded
// twice. FFmpeg reads the concatenated segments as one stream and writes every
// sample it decodes, so repeated audio would otherwise come out again.

const (
	tsPacketSize = 188
	// ptsWrap is the range of the 33-bit, 90 kHz presentation timestamps.
	ptsWrap = int64(1) << 33
)

// tsAudioSpan returns the timestamps (90 kHz) of the first and the last audio
// PES packet of a transport stream segment.
func tsAudioSpan(data []byte) (first, last int64, ok bool) {
	pmtPID, audioPID := -1, -1
	for off := 0; off+tsPacketSize <= len(data); off += tsPacketSize {
		pkt := data[off : off+tsPacketSize]
		if pkt[0] != 0x47 {
			return 0, 0, false
		}
		start := pkt[1]&0x40 != 0
		pid := int(pkt[1]&0x1f)<<8 | int(pkt[2])
		payload := 4
		switch pkt[3] >> 4 & 0x3 {
		case 0, 2: // no payload
			continue
		case 3:
			payload += 1 + int(pkt[4])
		}
		if payload >= tsPacketSize {
			continue
		}
		body := pkt[payload:]
		switch {
		case pid == 0 && start && pmtPID < 0:
			pmtPID = patProgramMap(body)
		case pid == pmtPID && start && audioPID < 0:
			audioPID = pmtAudioPID(body)
		case pid == audioPID && start:
			if pts, found := pesPTS(body); found {
				if !ok {
					first, ok = pts, true
				}
				last = pts
			}
		}
	}
	return first, last, ok
}

// psiSection skips the pointer field of a section that starts in this packet.
func psiSection(body []byte) []byte {
	if len(body) < 1 || 1+int(body[0]) >= len(body) {
		return nil
	}
	return body[1+int(body[0]):]
}

func patProgramMap(body []byte) int {
	s := psiSection(body)
	if len(s) < 8 || s[0] != 0x00 {
		return -1
	}
	end := min(3+(int(s[1]&0x0f)<<8|int(s[2]))-4, len(s))
	for i := 8; i+4 <= end; i += 4 {
		if program := int(s[i])<<8 | int(s[i+1]); program != 0 {
			return int(s[i+2]&0x1f)<<8 | int(s[i+3])
		}
	}
	return -1
}

func pmtAudioPID(body []byte) int {
	s := psiSection(body)
	if len(s) < 12 || s[0] != 0x02 {
		return -1
	}
	end := min(3+(int(s[1]&0x0f)<<8|int(s[2]))-4, len(s))
	i := 12 + (int(s[10]&0x0f)<<8 | int(s[11]))
	for i+5 <= end {
		kind := s[i]
		pid := int(s[i+1]&0x1f)<<8 | int(s[i+2])
		switch kind {
		case 0x03, 0x04, 0x0f, 0x11: // MPEG audio, AAC (ADTS), AAC (LATM)
			return pid
		}
		i += 5 + (int(s[i+3]&0x0f)<<8 | int(s[i+4]))
	}
	return -1
}

func pesPTS(body []byte) (int64, bool) {
	if len(body) < 14 || body[0] != 0 || body[1] != 0 || body[2] != 1 || body[7]&0x80 == 0 {
		return 0, false
	}
	p := body[9:14]
	return int64(p[0]>>1&0x07)<<30 | int64(p[1])<<22 | int64(p[2]>>1)<<15 | int64(p[3])<<7 | int64(p[4]>>1), true
}

// ptsAfter reports how far b lies after a (negative: before), across the wrap.
func ptsAfter(a, b int64) int64 {
	d := ((b-a)%ptsWrap + ptsWrap) % ptsWrap
	if d >= ptsWrap/2 {
		d -= ptsWrap
	}
	return d
}

// audioTimeline remembers how far the audio fed to the decoder reaches.
type audioTimeline struct {
	last  int64
	known bool
}

// repeats reports whether a segment's audio was already fed completely. A
// timeline that jumps back by more than a minute is a restart, not a repeat.
func (t *audioTimeline) repeats(first, last int64) bool {
	if !t.known {
		return false
	}
	back := -ptsAfter(t.last, first)
	return back >= 0 && back < 60*90000 && ptsAfter(t.last, last) <= 0
}

func (t *audioTimeline) fed(last int64) {
	if !t.known || ptsAfter(t.last, last) > 0 || -ptsAfter(t.last, last) >= 60*90000 {
		t.last, t.known = last, true
	}
}
