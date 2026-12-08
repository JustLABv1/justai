package server

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
)

// A live stream source is captured by one backend replica at a time. The
// capturing replica renews a short lease in transcription_stream_sources; when
// it stops (or dies), another replica's scheduler claims the source once the
// lease is released or expired.
const (
	streamSourceLeaseTTL   = 30 * time.Second
	streamSourceLeaseRenew = 5 * time.Second
	streamSourceLeaseQuery = 5 * time.Second
)

func (m *TranscriptionManager) streamLeaseOwner() string {
	if m.app == nil {
		return ""
	}
	return m.app.instanceID
}

// claimStreamSourceLease reports whether this replica may capture the source.
// Without a database or instance identity (unit tests) there is nothing to
// coordinate with and the claim always succeeds.
func (m *TranscriptionManager) claimStreamSourceLease(sourceID uuid.UUID) bool {
	owner := m.streamLeaseOwner()
	if m.DB == nil || owner == "" {
		return true
	}
	ctx, cancel := context.WithTimeout(context.Background(), streamSourceLeaseQuery)
	defer cancel()
	var claimed uuid.UUID
	err := m.DB.QueryRowContext(ctx, `UPDATE transcription_stream_sources
		SET lease_owner = $2, lease_until = now() + $3 * interval '1 second'
		WHERE source_id = $1 AND (lease_owner IS NULL OR lease_owner = $2 OR lease_until IS NULL OR lease_until < now())
		RETURNING source_id`, sourceID, owner, streamSourceLeaseTTL.Seconds()).Scan(&claimed)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		slog.Warn("stream source lease could not be claimed", "sourceId", sourceID, "error", err)
	}
	return err == nil
}

// keepStreamSourceLease renews the lease while the capture runs. It cancels the
// capture when the lease was lost, or when the source, its session or the stream
// was stopped, possibly by a request that reached another replica.
func (m *TranscriptionManager) keepStreamSourceLease(ctx context.Context, sourceID uuid.UUID, cancel context.CancelFunc, done chan<- struct{}) {
	defer close(done)
	owner := m.streamLeaseOwner()
	if m.DB == nil || owner == "" {
		return
	}
	ticker := time.NewTicker(streamSourceLeaseRenew)
	defer ticker.Stop()
	renewed := time.Now()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		queryCtx, queryCancel := context.WithTimeout(ctx, streamSourceLeaseQuery)
		var kept uuid.UUID
		err := m.DB.QueryRowContext(queryCtx, `UPDATE transcription_stream_sources stream
			SET lease_until = now() + $3 * interval '1 second'
			FROM transcription_sources source, transcription_sessions session
			WHERE stream.source_id = $1 AND stream.lease_owner = $2
			  AND source.id = stream.source_id AND session.id = source.session_id
			  AND stream.status NOT IN ('stopped', 'failed')
			  AND source.status <> 'stopped'
			  AND session.status IN ('waiting', 'live', 'paused')
			RETURNING stream.source_id`, sourceID, owner, streamSourceLeaseTTL.Seconds()).Scan(&kept)
		queryCancel()
		switch {
		case err == nil:
			renewed = time.Now()
		case errors.Is(err, sql.ErrNoRows):
			slog.Info("stream source capture ended by lease check", "sourceId", sourceID)
			cancel()
			return
		case ctx.Err() != nil:
			return
		default:
			// A database hiccup keeps the capture running, but never past the
			// lease another replica would consider expired.
			if time.Since(renewed) >= streamSourceLeaseTTL-streamSourceLeaseRenew {
				slog.Warn("stream source lease expired while the database was unreachable", "sourceId", sourceID, "error", err)
				cancel()
				return
			}
		}
	}
}

func (m *TranscriptionManager) releaseStreamSourceLease(sourceID uuid.UUID) {
	owner := m.streamLeaseOwner()
	if m.DB == nil || owner == "" {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), streamSourceLeaseQuery)
	defer cancel()
	_, _ = m.DB.ExecContext(ctx, `UPDATE transcription_stream_sources SET lease_owner = NULL, lease_until = NULL WHERE source_id = $1 AND lease_owner = $2`, sourceID, owner)
}
