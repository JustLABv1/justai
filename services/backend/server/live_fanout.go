package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

// Realtime transcription clients are connected to one backend replica, while
// the work that produces their events (stream captures, workers, requests) can
// run on any replica. The live fanout forwards every hub operation to the other
// replicas over Postgres LISTEN/NOTIFY, so no extra infrastructure is needed.
//
// Delivery is best effort: a notification lost during a listener reconnect is
// not replayed. Clients receive a full snapshot whenever they (re)connect.
const (
	liveFanoutChannel = "justai_live"
	// NOTIFY payloads are limited to 8000 bytes. Larger events are parked in
	// live_fanout_events and the notification carries only their id.
	liveFanoutInlineLimit = 7500
	liveFanoutQueueSize   = 1024
	liveFanoutParkedTTL   = 5 * time.Minute
	liveFanoutQueryLimit  = 5 * time.Second

	liveFanoutBroadcast    = "broadcast"
	liveFanoutCloseSession = "close_session"
	liveFanoutCloseSource  = "close_source"
	liveFanoutCancelWork   = "cancel_work"
)

type liveFanoutEvent struct {
	Origin    string          `json:"o"`
	Kind      string          `json:"k"`
	SessionID uuid.UUID       `json:"s"`
	SourceID  uuid.UUID       `json:"r,omitempty"`
	Type      string          `json:"t,omitempty"`
	Data      json.RawMessage `json:"d,omitempty"`
}

type liveFanout struct {
	db     *sql.DB
	origin string
	queue  chan []byte
}

func (m *TranscriptionManager) startLiveFanout(ctx context.Context) {
	if m.DB == nil || m.app == nil || strings.TrimSpace(m.Config.DatabaseURL) == "" {
		return
	}
	fanout := &liveFanout{db: m.DB, origin: m.app.instanceID, queue: make(chan []byte, liveFanoutQueueSize)}
	go fanout.publishLoop(ctx)
	go fanout.listenLoop(ctx, m.Config.DatabaseURL, m.deliverLive)
	m.fanout.Store(fanout)
}

// publishLive forwards a hub operation to the other replicas. It never blocks
// the caller; the event is serialized immediately because data may change.
func (m *TranscriptionManager) publishLive(event liveFanoutEvent, data any) {
	fanout := m.fanout.Load()
	if fanout == nil {
		return
	}
	event.Origin = fanout.origin
	if data != nil {
		encoded, err := json.Marshal(data)
		if err != nil {
			slog.Warn("live event could not be encoded for other replicas", "type", event.Type, "error", err)
			return
		}
		event.Data = encoded
	}
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	select {
	case fanout.queue <- payload:
	default:
		liveStreamEvents.inc("fanout_dropped")
		slog.Warn("live fanout queue is full; event dropped for other replicas", "type", event.Type, "sessionId", event.SessionID)
	}
}

func (m *TranscriptionManager) deliverLive(event liveFanoutEvent) {
	switch event.Kind {
	case liveFanoutBroadcast:
		var data any
		if len(event.Data) > 0 {
			data = event.Data
		}
		m.deliverBroadcast(event.SessionID, event.Type, data)
	case liveFanoutCloseSession:
		m.closeSessionClients(event.SessionID)
	case liveFanoutCloseSource:
		m.closeSourceClients(event.SessionID, event.SourceID)
	case liveFanoutCancelWork:
		m.cancelSessionWork(event.SessionID)
	}
}

func (f *liveFanout) publishLoop(ctx context.Context) {
	cleanup := time.NewTicker(time.Minute)
	defer cleanup.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-cleanup.C:
			queryCtx, cancel := context.WithTimeout(ctx, liveFanoutQueryLimit)
			_, _ = f.db.ExecContext(queryCtx, `DELETE FROM live_fanout_events WHERE created_at < now() - $1 * interval '1 second'`, liveFanoutParkedTTL.Seconds())
			cancel()
		case payload := <-f.queue:
			if err := f.publish(ctx, payload); err != nil && ctx.Err() == nil {
				slog.Warn("live event could not be sent to other replicas", "error", err)
			}
		}
	}
}

func (f *liveFanout) publish(ctx context.Context, payload []byte) error {
	queryCtx, cancel := context.WithTimeout(ctx, liveFanoutQueryLimit)
	defer cancel()
	message := string(payload)
	if len(payload) > liveFanoutInlineLimit {
		var id int64
		if err := f.db.QueryRowContext(queryCtx, `INSERT INTO live_fanout_events (payload) VALUES ($1) RETURNING id`, payload).Scan(&id); err != nil {
			return err
		}
		message = "#" + strconv.FormatInt(id, 10)
	}
	_, err := f.db.ExecContext(queryCtx, `SELECT pg_notify($1, $2)`, liveFanoutChannel, message)
	return err
}

func (f *liveFanout) listenLoop(ctx context.Context, databaseURL string, deliver func(liveFanoutEvent)) {
	listener := pq.NewListener(databaseURL, time.Second, 30*time.Second, func(event pq.ListenerEventType, err error) {
		switch event {
		case pq.ListenerEventConnectionAttemptFailed, pq.ListenerEventDisconnected:
			slog.Warn("live fanout listener lost its database connection", "error", err)
		case pq.ListenerEventReconnected:
			slog.Info("live fanout listener reconnected")
		}
	})
	defer listener.Close()
	if err := listener.Listen(liveFanoutChannel); err != nil {
		slog.Error("live fanout listener could not subscribe; realtime events stay on their replica", "error", err)
		return
	}
	ping := time.NewTicker(90 * time.Second)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ping.C:
			_ = listener.Ping()
		case notification := <-listener.Notify:
			if notification == nil {
				// Reconnected: notifications sent meanwhile are lost.
				continue
			}
			event, ok := f.decode(ctx, notification.Extra)
			if !ok || event.Origin == f.origin {
				continue
			}
			deliver(event)
		}
	}
}

func (f *liveFanout) decode(ctx context.Context, message string) (liveFanoutEvent, bool) {
	var event liveFanoutEvent
	payload := []byte(message)
	if strings.HasPrefix(message, "#") {
		id, err := strconv.ParseInt(message[1:], 10, 64)
		if err != nil {
			return event, false
		}
		queryCtx, cancel := context.WithTimeout(ctx, liveFanoutQueryLimit)
		err = f.db.QueryRowContext(queryCtx, `SELECT payload FROM live_fanout_events WHERE id = $1`, id).Scan(&payload)
		cancel()
		if err != nil {
			slog.Warn("parked live event could not be loaded", "id", id, "error", err)
			return event, false
		}
	}
	if err := json.Unmarshal(payload, &event); err != nil {
		return event, false
	}
	return event, true
}
