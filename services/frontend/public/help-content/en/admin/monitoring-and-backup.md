# Monitoring and backup

## Monitoring

| Page | Contents |
| --- | --- |
| **Overview** | Key figures of the instance at a glance. |
| **Health** | **Service health** of database, providers and agents (*Operational*, *Degraded*, *Unavailable*), **Background workers** with their last heartbeat, and **Transcription workers** with utilization and queue. |
| **Analytics** | Usage across all workspaces: requests, success rate, latency, tokens, tool calls, filterable by workspace, endpoint and model. |
| **Audit** | Recorded platform actions with their request details, searchable and filterable by action, resource type and actor. |

Check **Health** when users report stuck transcriptions or agent runs: a worker
without a recent heartbeat or a full queue usually shows the cause directly.

## Storage

**Platform admin → Storage** shows what takes up space: recordings, videos and
temporary files, the database by area, the workspaces with the most files and,
for a local directory, the free space on the disk. The check repeats every day;
**Check now** runs it right away.

**Files without a transcription** are left behind when a transcription, user or
workspace was deleted but its files were not. **Clean up** deletes them
permanently. JustAI never does this on its own, and it leaves alone:

- files from the last 24 hours, as they may still be in use,
- files it did not create (*Not created by JustAI*).

**Before cleaning up:** if another JustAI installation uses the same bucket or
directory, its files also look like leftovers here. Do not clean up in that case.

## Backup

**Platform admin → Backup** saves the whole instance as one ZIP archive.

1. Optionally turn off **Include stored files** (recordings and uploaded videos)
   if the storage directory or S3 bucket is backed up another way.
2. **Create backup** and **Download backup**.

Sign-in sessions, one-time tokens and worker heartbeats are not included.

**Encryption key:** API keys, MCP secrets and recording keys stay encrypted in
the backup. Only an instance with the same `JUSTAI_ENCRYPTION_KEY` can read them.
Keep the key separate from the backup.

## Restoring

A restore **replaces all data** on the instance and signs everyone out.

1. Stop live transcriptions and agent runs.
2. **Restore backup** → upload the archive. The upload can be paused and
   continues after an interruption.
3. JustAI checks the archive and shows its contents, version and warnings.
   Nothing has changed yet.
4. Type `RESTORE` to confirm and start.
5. Restart the backend and sign in with an account from the backup.

Backups from the same or an older version can be restored; backups from a newer
version cannot. For large archives, point `JUSTAI_BACKUP_STAGING_PATH` at a
volume with enough space.

All details: [Backup and restore](https://github.com/JustLABv1/justai/blob/main/docs/guide/backup-restore.md).
