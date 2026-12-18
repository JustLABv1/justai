package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const (
	// A file without a database row counts as orphaned only after this time, so
	// nothing that is being written, processed or restored is ever removed.
	storageOrphanMinAge    = 24 * time.Hour
	storageScanEvery       = 24 * time.Hour
	storageHeartbeatEvery  = 30 * time.Second
	storageStaleAfter      = 2 * time.Minute
	storageOrphanSampleMax = 50
	storageWorkspaceMax    = 20
)

const (
	storageKindRecording  = "recordings"
	storageKindVideo      = "videos"
	storageKindProcessing = "processing"
	storageKindUpload     = "uploads"
	storageKindOther      = "other"
)

var storageKinds = []string{storageKindRecording, storageKindVideo, storageKindProcessing, storageKindUpload, storageKindOther}

// storageUnit is what is kept or removed as a whole: a recording with all its
// parts, one video, one temporary file or one unfinished multipart upload.
type storageUnit struct {
	driver, kind, key, multipartID string
	bytes, files                   int64
	newest                         time.Time
}

type storageTotals struct {
	Key   string `json:"key"`
	Items int64  `json:"items"`
	Files int64  `json:"files"`
	Bytes int64  `json:"bytes"`
}

type storageStoreUsage struct {
	Driver    string `json:"driver"`
	Files     int64  `json:"files"`
	Bytes     int64  `json:"bytes"`
	DiskFree  int64  `json:"diskFree,omitempty"`
	DiskTotal int64  `json:"diskTotal,omitempty"`
	Failed    bool   `json:"failed,omitempty"`
}

type storageOrphan struct {
	Driver   string    `json:"driver"`
	Kind     string    `json:"kind"`
	Key      string    `json:"key"`
	Files    int64     `json:"files"`
	Bytes    int64     `json:"bytes"`
	Modified time.Time `json:"modified"`
}

type storageWorkspaceUsage struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Files int64     `json:"files"`
	Bytes int64     `json:"bytes"`
}

type storageReport struct {
	ScannedAt     time.Time               `json:"scannedAt"`
	Stores        []storageStoreUsage     `json:"stores"`
	Categories    []storageTotals         `json:"categories"`
	Orphans       []storageTotals         `json:"orphans"`
	OrphanTotal   storageTotals           `json:"orphanTotal"`
	Recent        storageTotals           `json:"recent"`
	OrphanSamples []storageOrphan         `json:"orphanSamples"`
	Workspaces    []storageWorkspaceUsage `json:"workspaces"`
	Database      struct {
		Bytes int64           `json:"bytes"`
		Areas []storageTotals `json:"areas"`
	} `json:"database"`
}

type storageCleanup struct {
	FinishedAt time.Time `json:"finishedAt"`
	Items      int64     `json:"items"`
	Files      int64     `json:"files"`
	Bytes      int64     `json:"bytes"`
	Failed     int64     `json:"failed"`
}

type storageUsageState struct {
	Status      string          `json:"status"`
	StartedAt   *time.Time      `json:"startedAt,omitempty"`
	Error       string          `json:"error,omitempty"`
	Report      *storageReport  `json:"report,omitempty"`
	LastCleanup *storageCleanup `json:"lastCleanup,omitempty"`
}

func storageKeyUUID(value string) bool {
	_, err := uuid.Parse(value)
	return err == nil && len(value) == 36
}

// classifyStorageKey tells which unit a stored file belongs to. Only names
// JustAI itself writes are recognised; everything else is never touched.
func classifyStorageKey(driver, key string) (kind, unit string) {
	parts := strings.Split(key, "/")
	if driver == backupDriverLocal {
		if len(parts) > 1 && storageKeyUUID(parts[0]) {
			return storageKindRecording, parts[0]
		}
		if name, legacy := strings.CutSuffix(key, ".enc"); legacy && len(parts) == 1 && storageKeyUUID(name) {
			return storageKindRecording, key
		}
		return storageKindOther, key
	}
	if len(parts) < 3 || !storageKeyUUID(parts[1]) {
		return storageKindOther, key
	}
	switch {
	case parts[0] == "transcription":
		return storageKindRecording, parts[0] + "/" + parts[1]
	case parts[0] == "transcription-video" && len(parts) == 3 && storageKeyUUID(parts[2]):
		return storageKindVideo, key
	case parts[0] == "transcription-processing" && len(parts) == 3:
		return storageKindProcessing, key
	}
	return storageKindOther, key
}

type storageOwner struct {
	id   uuid.NullUUID
	name string
}

func storageOwnerKey(driver, key string) string { return driver + ":" + key }

func (a *App) loadStorageOwners(ctx context.Context) (map[string]storageOwner, error) {
	rows, err := a.DB.QueryContext(ctx, `
		SELECT file.storage_driver, file.storage_key, organization.id, COALESCE(organization.name, '')
		FROM (SELECT storage_driver, storage_key, session_id FROM transcription_recordings
			UNION ALL SELECT storage_driver, storage_key, session_id FROM transcription_video_uploads) file
		JOIN transcription_sessions session ON session.id = file.session_id
		LEFT JOIN organizations organization ON organization.id = session.organization_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	owners := map[string]storageOwner{}
	for rows.Next() {
		var driver, key string
		var owner storageOwner
		if err := rows.Scan(&driver, &key, &owner.id, &owner.name); err != nil {
			return nil, err
		}
		owners[storageOwnerKey(driver, key)] = owner
	}
	return owners, rows.Err()
}

// scanStorage lists every stored file and matches it with the database. The
// database is read last, so a file written during the scan finds its row.
func (a *App) scanStorage(ctx context.Context) (storageReport, []storageUnit, error) {
	report := storageReport{ScannedAt: time.Now().UTC(), Stores: []storageStoreUsage{}, OrphanSamples: []storageOrphan{}, Workspaces: []storageWorkspaceUsage{}}
	stores := a.backupFileStores()
	units := map[string]*storageUnit{}
	incomplete := map[string]bool{}
	for _, driver := range sortedBackupDrivers(stores) {
		usage := storageStoreUsage{Driver: driver}
		err := stores[driver].List(ctx, func(object backupObject) error {
			usage.Files++
			usage.Bytes += object.Size
			kind, key := classifyStorageKey(driver, object.Key)
			mapKey := storageOwnerKey(driver, key)
			if kind == storageKindOther {
				mapKey = driver + ":" // only their sum is of interest
			}
			unit := units[mapKey]
			if unit == nil {
				unit = &storageUnit{driver: driver, kind: kind, key: key}
				units[mapKey] = unit
			}
			unit.files++
			unit.bytes += object.Size
			if object.Modified.After(unit.newest) {
				unit.newest = object.Modified
			}
			return nil
		})
		if err != nil {
			if ctx.Err() != nil {
				return report, nil, ctx.Err()
			}
			slog.Warn("stored files could not be listed", "driver", driver, "error", err)
			usage.Failed, incomplete[driver] = true, true
		}
		if driver == backupDriverLocal {
			usage.DiskFree, usage.DiskTotal = diskSpace(a.Config.Transcription.LocalStoragePath)
		}
		report.Stores = append(report.Stores, usage)
	}
	if storage, err := newS3Storage(a.Config); err == nil {
		// Parts of an unfinished upload take up space but are not listed as files.
		uploads, err := storage.listMultipartUploads(ctx, "transcription-video/")
		if err != nil {
			slog.Warn("unfinished uploads could not be listed", "error", err)
		}
		for _, upload := range uploads {
			if kind, _ := classifyStorageKey(backupDriverS3, upload.Key); kind == storageKindVideo {
				units["upload:"+upload.Key+":"+upload.UploadID] = &storageUnit{driver: backupDriverS3, kind: storageKindUpload, key: upload.Key, multipartID: upload.UploadID, newest: upload.Initiated}
			}
		}
	}
	owners, err := a.loadStorageOwners(ctx)
	if err != nil {
		return report, nil, err
	}

	categories, orphanKinds := map[string]*storageTotals{}, map[string]*storageTotals{}
	workspaces := map[uuid.UUID]*storageWorkspaceUsage{}
	add := func(totals map[string]*storageTotals, unit *storageUnit) {
		if totals[unit.kind] == nil {
			totals[unit.kind] = &storageTotals{Key: unit.kind}
		}
		totals[unit.kind].add(unit)
	}
	var orphans []storageUnit
	for _, unit := range units {
		owner, owned := owners[storageOwnerKey(unit.driver, unit.key)]
		if unit.kind != storageKindUpload {
			add(categories, unit)
		}
		switch {
		case owned && owner.id.Valid:
			workspace := workspaces[owner.id.UUID]
			if workspace == nil {
				workspace = &storageWorkspaceUsage{ID: owner.id.UUID, Name: owner.name}
				workspaces[owner.id.UUID] = workspace
			}
			workspace.Files += unit.files
			workspace.Bytes += unit.bytes
		case owned || unit.kind == storageKindOther || incomplete[unit.driver]:
			// Never judge files by a listing that stopped halfway.
		case unit.newest.IsZero() || report.ScannedAt.Sub(unit.newest) < storageOrphanMinAge:
			report.Recent.add(unit)
		default:
			add(orphanKinds, unit)
			report.OrphanTotal.add(unit)
			orphans = append(orphans, *unit)
		}
	}
	report.Categories, report.Orphans = sortedStorageTotals(categories), sortedStorageTotals(orphanKinds)
	sort.Slice(orphans, func(i, j int) bool {
		if orphans[i].bytes != orphans[j].bytes {
			return orphans[i].bytes > orphans[j].bytes
		}
		return orphans[i].key < orphans[j].key
	})
	for _, unit := range orphans[:min(len(orphans), storageOrphanSampleMax)] {
		report.OrphanSamples = append(report.OrphanSamples, storageOrphan{Driver: unit.driver, Kind: unit.kind, Key: unit.key, Files: unit.files, Bytes: unit.bytes, Modified: unit.newest})
	}
	for _, workspace := range workspaces {
		report.Workspaces = append(report.Workspaces, *workspace)
	}
	sort.Slice(report.Workspaces, func(i, j int) bool { return report.Workspaces[i].Bytes > report.Workspaces[j].Bytes })
	report.Workspaces = report.Workspaces[:min(len(report.Workspaces), storageWorkspaceMax)]
	return report, orphans, a.loadDatabaseUsage(ctx, &report)
}

func (t *storageTotals) add(unit *storageUnit) {
	t.Items++
	t.Files += unit.files
	t.Bytes += unit.bytes
}

func sortedStorageTotals(totals map[string]*storageTotals) []storageTotals {
	result := []storageTotals{}
	for _, kind := range storageKinds {
		if total := totals[kind]; total != nil {
			result = append(result, *total)
		}
	}
	return result
}

func (a *App) loadDatabaseUsage(ctx context.Context, report *storageReport) error {
	if err := a.DB.QueryRowContext(ctx, `SELECT pg_database_size(current_database())`).Scan(&report.Database.Bytes); err != nil {
		return err
	}
	rows, err := a.DB.QueryContext(ctx, `
		SELECT CASE
			WHEN relname ~ '^(transcription_|bundestag_|speaker_)' THEN 'transcripts'
			WHEN relname ~ '^(knowledge_|ingestion_|repository_|notes$)' THEN 'knowledge'
			WHEN relname ~ '^(generated_|document_templates$|agent_run_artifacts$)' THEN 'files'
			WHEN relname ~ '^(conversation|messages$|chat_|memories$)' THEN 'chats'
			WHEN relname ~ '^(audit_events$|api_request_logs$|api_token_requests$|chatgpt_plan_usage$)' THEN 'logs'
			ELSE 'other' END AS area,
			COUNT(*), SUM(pg_total_relation_size(c.oid))::bigint
		FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE n.nspname = 'public' AND c.relkind = 'r' GROUP BY area ORDER BY 3 DESC`)
	if err != nil {
		return err
	}
	defer rows.Close()
	report.Database.Areas = []storageTotals{}
	var named int64
	for rows.Next() {
		var area storageTotals
		if err := rows.Scan(&area.Key, &area.Items, &area.Bytes); err != nil {
			return err
		}
		if area.Key == "other" {
			continue
		}
		named += area.Bytes
		report.Database.Areas = append(report.Database.Areas, area)
	}
	// The rest includes what Postgres itself needs, so the areas add up to the total.
	report.Database.Areas = append(report.Database.Areas, storageTotals{Key: "other", Bytes: max(0, report.Database.Bytes-named)})
	return rows.Err()
}

func diskSpace(path string) (free, total int64) {
	var stat syscall.Statfs_t
	if syscall.Statfs(path, &stat) != nil {
		return 0, 0
	}
	return int64(stat.Bavail) * int64(stat.Bsize), int64(stat.Blocks) * int64(stat.Bsize)
}

// removeStorageOrphan looks the unit up once more right before removing it.
func (a *App) removeStorageOrphan(ctx context.Context, unit storageUnit) error {
	var owned bool
	if err := a.DB.QueryRowContext(ctx, `
		SELECT EXISTS (SELECT 1 FROM transcription_recordings WHERE storage_driver = $1 AND storage_key = $2)
			OR EXISTS (SELECT 1 FROM transcription_video_uploads WHERE storage_driver = $1 AND storage_key = $2)`, unit.driver, unit.key).Scan(&owned); err != nil {
		return err
	}
	if owned {
		return errStorageUnitOwned
	}
	if unit.kind == storageKindRecording {
		return a.Live.deleteRecordingFiles(ctx, unit.driver, unit.key)
	}
	storage, err := newS3Storage(a.Config)
	if err != nil {
		return err
	}
	if unit.kind == storageKindUpload {
		if err := storage.abortMultipart(ctx, unit.key, unit.multipartID); err != nil && !s3ErrorHasStatus(err, http.StatusNotFound) {
			return err
		}
		return nil
	}
	return storage.delete(ctx, unit.key)
}

var errStorageUnitOwned = errors.New("the file belongs to a transcription again")

func (a *App) cleanStorage(ctx context.Context, orphans []storageUnit) (storageCleanup, error) {
	var result storageCleanup
	for _, unit := range orphans {
		err := a.removeStorageOrphan(ctx, unit)
		if ctx.Err() != nil {
			return result, ctx.Err()
		}
		if errors.Is(err, errStorageUnitOwned) {
			continue
		}
		if err != nil {
			slog.Warn("orphaned file could not be removed", "driver", unit.driver, "key", unit.key, "error", err)
			result.Failed++
			continue
		}
		result.Items++
		result.Files += unit.files
		result.Bytes += unit.bytes
	}
	result.FinishedAt = time.Now().UTC()
	return result, nil
}

// claimStorageJob lets one instance at a time scan or clean. A job whose
// instance went away stops its heartbeat and can be replaced.
func (a *App) claimStorageJob(ctx context.Context, status string, onlyIfDue bool) (bool, error) {
	// Restoring a backup empties the table.
	if _, err := a.DB.ExecContext(ctx, `INSERT INTO storage_usage (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING`); err != nil {
		return false, err
	}
	result, err := a.DB.ExecContext(ctx, `
		UPDATE storage_usage SET status = $1, started_at = now(), heartbeat_at = now(), error = ''
		WHERE id AND (status = 'idle' OR heartbeat_at < now() - $2 * interval '1 second')
			AND (NOT $3 OR started_at IS NULL OR started_at < now() - $4 * interval '1 second')`,
		status, storageStaleAfter.Seconds(), onlyIfDue, storageScanEvery.Seconds())
	if err != nil {
		return false, err
	}
	claimed, err := result.RowsAffected()
	return claimed == 1, err
}

func (a *App) runStorageJob(ctx context.Context, clean bool) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	go func() {
		ticker := time.NewTicker(storageHeartbeatEvery)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				_, _ = a.DB.ExecContext(ctx, `UPDATE storage_usage SET heartbeat_at = now() WHERE id AND status <> 'idle'`)
			}
		}
	}()
	report, orphans, err := a.scanStorage(ctx)
	var cleanup any
	if err == nil && clean {
		var done storageCleanup
		if done, err = a.cleanStorage(ctx, orphans); err == nil {
			cleanup = string(jsonRaw(done))
			report, _, err = a.scanStorage(ctx)
		}
	}
	if err != nil {
		slog.Error("storage check failed", "cleanup", clean, "error", err)
		finishCtx, stop := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer stop()
		_, _ = a.DB.ExecContext(finishCtx, `UPDATE storage_usage SET status = 'idle', error = 'storage_check_failed', last_cleanup = COALESCE($1::jsonb, last_cleanup) WHERE id`, cleanup)
		return
	}
	if _, err := a.DB.ExecContext(ctx, `UPDATE storage_usage SET status = 'idle', error = '', report = $1::jsonb, last_cleanup = COALESCE($2::jsonb, last_cleanup) WHERE id`, string(jsonRaw(report)), cleanup); err != nil {
		slog.Error("storage report could not be saved", "error", err)
	}
}

// storageScanLoop keeps the report current without anyone opening the page. It
// only looks; removing files always takes an administrator.
func (a *App) storageScanLoop(ctx context.Context) {
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if claimed, err := a.claimStorageJob(ctx, "scanning", true); err == nil && claimed {
				a.runStorageJob(ctx, false)
			}
		}
	}
}

func (a *App) loadStorageUsage(ctx context.Context) (storageUsageState, error) {
	var state storageUsageState
	var startedAt sql.NullTime
	var report, cleanup []byte
	err := a.DB.QueryRowContext(ctx, `
		SELECT CASE WHEN status <> 'idle' AND heartbeat_at < now() - $1 * interval '1 second' THEN 'idle' ELSE status END,
			started_at, error, report, last_cleanup FROM storage_usage WHERE id`, storageStaleAfter.Seconds()).Scan(&state.Status, &startedAt, &state.Error, &report, &cleanup)
	if errors.Is(err, sql.ErrNoRows) {
		state.Status = "idle"
		return state, nil
	}
	if err != nil {
		return state, err
	}
	if startedAt.Valid {
		state.StartedAt = &startedAt.Time
	}
	if len(report) > 0 {
		if err := json.Unmarshal(report, &state.Report); err != nil {
			return state, err
		}
	}
	if len(cleanup) > 0 {
		if err := json.Unmarshal(cleanup, &state.LastCleanup); err != nil {
			return state, err
		}
	}
	return state, nil
}

func (a *App) getPlatformStorage(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	state, err := a.loadStorageUsage(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, state)
}

func (a *App) scanPlatformStorage(c *gin.Context)  { a.startStorageJob(c, false) }
func (a *App) cleanPlatformStorage(c *gin.Context) { a.startStorageJob(c, true) }

func (a *App) startStorageJob(c *gin.Context, clean bool) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	status := "scanning"
	if clean {
		status = "cleaning"
		// A restore brings back rows and files that look orphaned until it is done.
		var restoring bool
		if err := a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM backup_restore_jobs WHERE status = $1)`, backupJobRestoring).Scan(&restoring); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if restoring {
			writeError(c, http.StatusConflict, publicError("restore_running", "a restore is already running"))
			return
		}
	}
	claimed, err := a.claimStorageJob(c, status, false)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !claimed {
		writeError(c, http.StatusConflict, publicError("storage_check_running", "a storage check is already running"))
		return
	}
	if clean {
		a.writePlatformAudit(c, "platform.storage.cleanup_started", "storage", nil, gin.H{})
	}
	go a.runStorageJob(a.Live.backgroundContext(), clean)
	state, err := a.loadStorageUsage(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusAccepted, state)
}

// storageAttention points administrators to files that can be cleaned up.
func (a *App) storageAttention(ctx context.Context) []platformAttentionItem {
	state, err := a.loadStorageUsage(ctx)
	if err != nil || state.Report == nil || state.Report.OrphanTotal.Items == 0 {
		return nil
	}
	return []platformAttentionItem{{
		ID: "storage-orphans", Severity: "info", Title: "Files without a transcription",
		Description: "Stored files no longer belong to anything and can be cleaned up.", Tab: "storage",
		Metric: state.Report.OrphanTotal.Items,
	}}
}
