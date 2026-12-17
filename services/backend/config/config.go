package config

import (
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"net/mail"
	"net/url"
	"os"
	"strconv"
	"strings"

	"github.com/goccy/go-yaml"
)

type Config struct {
	Port                string
	MetricsToken        string
	DatabaseURL         string
	JWTSecret           []byte
	JWTIssuer           string
	JWTAudience         string
	JWTKeyID            string
	EncryptionKey       []byte
	FrontendOrigins     []string
	OIDC                OIDCConfig
	MCPOAuthRedirectURL string
	AllowPrivate        bool
	DevSeed             bool
	SecureCookies       bool
	CookieSameSite      string
	CookieDomain        string
	RepositoryMaxFiles  int
	// BackupStagingPath holds uploaded instance backups until they are
	// restored. Empty means a directory below the OS temp directory.
	BackupStagingPath string
	Transcription     TranscriptionConfig
	CodeRunner        CodeRunnerConfig
	MeetingBot        MeetingBotConfig
	StreamRelay       StreamRelayConfig
	StreamRelays      []StreamRelayConfig
	// PublicURL is where people open JustAI; links in e-mails and push messages point
	// there. Empty means the first frontend origin.
	PublicURL string
	SMTP      SMTPConfig
}

// SMTPConfig sends notification e-mails. E-mail is off while Host is empty.
type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string
	// Security is "starttls" (default), "tls" (implicit, usually port 465) or "none".
	Security string
}

// StreamRelayConfig points at an external livestream relay. For the single
// stream_relay entry, the environment variables JUSTAI_STREAM_RELAY_URL,
// _TOKEN_FILE and _TOKEN take precedence (applied in package streamrelay).
// Token (inline) is used only when no token file is configured.
type StreamRelayConfig struct {
	Name      string
	URL       string
	Token     string
	TokenFile string
}

// CodeRunnerConfig points at the isolated code-runner service. The run_code
// chat tool is only offered when URL is set.
type CodeRunnerConfig struct {
	URL   string
	Token string
}

// MeetingBotConfig points at the meeting-bot service (services/meeting-bot). Bots
// can only join meetings automatically when URL is set.
type MeetingBotConfig struct {
	URL   string
	Token string
}

type TranscriptionConfig struct {
	StorageDriver                    string
	LocalStoragePath                 string
	S3Endpoint                       string
	S3ProcessingEndpoint             string
	S3Region                         string
	S3Bucket                         string
	S3AccessKey                      string
	S3SecretKey                      string
	AudioRetentionDays               int
	DiarizationWindow                int
	DiarizationOverlap               int
	StreamingChunkMs                 int
	StreamingOverlapMs               int
	StreamingPromptChars             int
	VideoTranscriptionChunkMs        int
	VideoTranscriptionOverlapMs      int
	VideoTranscriptionWorkers        int
	VideoTranscriptionWorkerCapacity int
	MaxSessionHours                  int
	VideoUploadMaxBytes              int64
	VideoUploadPartBytes             int64
	VideoMaxDurationHours            int
	LiveStreamReconnectSeconds       int
	// Pinned names the limits set explicitly in config.yaml or the environment
	// (audioRetentionDays, maxSessionHours, videoUploadMaxBytes,
	// videoMaxDurationHours, liveStreamReconnectSeconds). Only the others can be
	// changed by a platform admin.
	Pinned map[string]bool
}

type OIDCConfig struct {
	Issuer       string
	ClientID     string
	ClientSecret string
	RedirectURL  string
}

type fileConfig struct {
	Port                string                  `yaml:"port"`
	MetricsToken        string                  `yaml:"metrics_token"`
	DatabaseURL         string                  `yaml:"database_url"`
	JWTSecret           string                  `yaml:"jwt_secret"`
	JWTIssuer           string                  `yaml:"jwt_issuer"`
	JWTAudience         string                  `yaml:"jwt_audience"`
	JWTKeyID            string                  `yaml:"jwt_key_id"`
	EncryptionKey       string                  `yaml:"encryption_key"`
	FrontendOrigins     []string                `yaml:"frontend_origins"`
	OIDC                fileOIDCConfig          `yaml:"oidc"`
	MCPOAuthRedirectURL string                  `yaml:"mcp_oauth_redirect_url"`
	AllowPrivate        *bool                   `yaml:"allow_private_targets"`
	DevSeed             *bool                   `yaml:"dev_seed"`
	SecureCookies       *bool                   `yaml:"secure_cookies"`
	CookieSameSite      string                  `yaml:"cookie_same_site"`
	CookieDomain        string                  `yaml:"cookie_domain"`
	RepositoryMaxFiles  int                     `yaml:"repository_max_files"`
	BackupStagingPath   string                  `yaml:"backup_staging_path"`
	Transcription       fileTranscriptionConfig `yaml:"transcription"`
	CodeRunner          fileCodeRunnerConfig    `yaml:"code_runner"`
	MeetingBot          fileMeetingBotConfig    `yaml:"meeting_bot"`
	StreamRelay         fileStreamRelayConfig   `yaml:"stream_relay"`
	StreamRelays        []fileStreamRelayConfig `yaml:"stream_relays"`
	PublicURL           string                  `yaml:"public_url"`
	SMTP                fileSMTPConfig          `yaml:"smtp"`
}

type fileSMTPConfig struct {
	Host     string `yaml:"host"`
	Port     int    `yaml:"port"`
	Username string `yaml:"username"`
	Password string `yaml:"password"`
	From     string `yaml:"from"`
	Security string `yaml:"security"`
}

type fileStreamRelayConfig struct {
	Name      string `yaml:"name"`
	URL       string `yaml:"url"`
	Token     string `yaml:"token"`
	TokenFile string `yaml:"token_file"`
}

type fileCodeRunnerConfig struct {
	URL   string `yaml:"url"`
	Token string `yaml:"token"`
}

type fileMeetingBotConfig struct {
	URL   string `yaml:"url"`
	Token string `yaml:"token"`
}

type fileTranscriptionConfig struct {
	StorageDriver                    string `yaml:"storage_driver"`
	LocalStoragePath                 string `yaml:"local_storage_path"`
	S3Endpoint                       string `yaml:"s3_endpoint"`
	S3ProcessingEndpoint             string `yaml:"s3_processing_endpoint"`
	S3Region                         string `yaml:"s3_region"`
	S3Bucket                         string `yaml:"s3_bucket"`
	S3AccessKey                      string `yaml:"s3_access_key"`
	S3SecretKey                      string `yaml:"s3_secret_key"`
	AudioRetentionDays               int    `yaml:"audio_retention_days"`
	DiarizationWindow                int    `yaml:"diarization_window_seconds"`
	DiarizationOverlap               int    `yaml:"diarization_overlap_seconds"`
	StreamingChunkMs                 int    `yaml:"streaming_chunk_ms"`
	StreamingOverlapMs               int    `yaml:"streaming_overlap_ms"`
	StreamingPromptChars             int    `yaml:"streaming_prompt_chars"`
	VideoTranscriptionChunkMs        int    `yaml:"video_transcription_chunk_ms"`
	VideoTranscriptionOverlapMs      int    `yaml:"video_transcription_overlap_ms"`
	VideoTranscriptionWorkers        int    `yaml:"video_transcription_workers"`
	VideoTranscriptionWorkerCapacity int    `yaml:"video_transcription_worker_capacity"`
	MaxSessionHours                  int    `yaml:"max_session_hours"`
	VideoUploadMaxBytes              int64  `yaml:"video_upload_max_bytes"`
	VideoUploadPartBytes             int64  `yaml:"video_upload_part_bytes"`
	VideoMaxDurationHours            int    `yaml:"video_max_duration_hours"`
	LiveStreamReconnectSeconds       int    `yaml:"live_stream_reconnect_seconds"`
}

type fileOIDCConfig struct {
	Issuer       string `yaml:"issuer"`
	ClientID     string `yaml:"client_id"`
	ClientSecret string `yaml:"client_secret"`
	RedirectURL  string `yaml:"redirect_url"`
}

func Load(configPath string) (Config, error) {
	fileValues, err := readFileConfig(configPath)
	if err != nil {
		return Config{}, err
	}

	environment := strings.ToLower(strings.TrimSpace(os.Getenv("JUSTAI_ENV")))
	isProduction := environment == "production" || environment == "prod"
	jwtValue := getenvOrFile("JUSTAI_JWT_SECRET", fileValues.JWTSecret, "justai-local-development-secret-change-me")
	encryptionValue := getenvOrFile("JUSTAI_ENCRYPTION_KEY", fileValues.EncryptionKey, "justai-local-encryption-key-change-me")
	if isProduction {
		if isDevelopmentSecret(jwtValue) || len(jwtValue) < 32 {
			return Config{}, fmt.Errorf("JUSTAI_JWT_SECRET must be a unique secret of at least 32 characters in production")
		}
		if isDevelopmentSecret(encryptionValue) || len(encryptionValue) < 16 {
			return Config{}, fmt.Errorf("JUSTAI_ENCRYPTION_KEY must be a unique secret in production")
		}
	}
	jwtSecret := []byte(jwtValue)
	encryptionKey := []byte(encryptionValue)
	encryptionSum := sha256.Sum256(encryptionKey)
	secureCookies := getenvBoolOrFile("JUSTAI_SECURE_COOKIES", fileValues.SecureCookies, isProduction)
	cookieSameSite := strings.ToLower(strings.TrimSpace(getenvOrFile("JUSTAI_COOKIE_SAMESITE", fileValues.CookieSameSite, "lax")))
	if cookieSameSite != "lax" && cookieSameSite != "strict" && cookieSameSite != "none" {
		return Config{}, fmt.Errorf("JUSTAI_COOKIE_SAMESITE must be lax, strict, or none")
	}
	if cookieSameSite == "none" && !secureCookies {
		return Config{}, fmt.Errorf("SameSite=None cookies require secure cookies")
	}
	devSeed := getenvBoolOrFile("JUSTAI_DEV_SEED", fileValues.DevSeed, !isProduction)
	if isProduction && devSeed {
		return Config{}, fmt.Errorf("JUSTAI_DEV_SEED must be false in production")
	}
	if isProduction && !secureCookies {
		return Config{}, fmt.Errorf("JUSTAI_SECURE_COOKIES must be true in production")
	}
	mcpOAuthRedirectURL := getenvOrFile("JUSTAI_MCP_OAUTH_REDIRECT_URL", fileValues.MCPOAuthRedirectURL, "http://localhost:8080/api/v1/mcp/oauth/callback")
	if parsed, err := url.Parse(mcpOAuthRedirectURL); err != nil || parsed.Scheme == "" || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return Config{}, fmt.Errorf("JUSTAI_MCP_OAUTH_REDIRECT_URL must be an absolute http(s) URL")
	}
	if isProduction && mcpOAuthRedirectURL == "http://localhost:8080/api/v1/mcp/oauth/callback" {
		return Config{}, fmt.Errorf("JUSTAI_MCP_OAUTH_REDIRECT_URL must be configured in production")
	}
	repositoryMaxFiles := intOrFile("JUSTAI_REPOSITORY_MAX_FILES", fileValues.RepositoryMaxFiles, 200)
	if repositoryMaxFiles < 1 || repositoryMaxFiles > 5000 {
		return Config{}, fmt.Errorf("JUSTAI_REPOSITORY_MAX_FILES must be between 1 and 5000")
	}
	streamRelays := streamRelayConfigs(fileValues.StreamRelays)
	if raw := strings.TrimSpace(os.Getenv("JUSTAI_STREAM_RELAYS")); raw != "" {
		fromEnv, err := ParseStreamRelays(raw)
		if err != nil {
			return Config{}, err
		}
		streamRelays = append(streamRelays, fromEnv...)
	}
	codeRunner, err := codeRunnerConfig(fileValues.CodeRunner)
	if err != nil {
		return Config{}, err
	}
	meetingBot, err := meetingBotConfig(fileValues.MeetingBot)
	if err != nil {
		return Config{}, err
	}
	smtp, err := smtpConfig(fileValues.SMTP)
	if err != nil {
		return Config{}, err
	}
	publicURL := strings.TrimRight(getenvOrFile("JUSTAI_PUBLIC_URL", fileValues.PublicURL, ""), "/")
	if publicURL != "" {
		if parsed, err := url.Parse(publicURL); err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			return Config{}, fmt.Errorf("JUSTAI_PUBLIC_URL must be an absolute http(s) URL")
		}
	}
	metricsToken := getenvOrFile("JUSTAI_METRICS_TOKEN", fileValues.MetricsToken, "")
	if metricsToken != "" && len(metricsToken) < 16 {
		return Config{}, fmt.Errorf("JUSTAI_METRICS_TOKEN must be at least 16 characters")
	}
	return Config{
		Port:            getenvOrFile("JUSTAI_PORT", fileValues.Port, "8080"),
		MetricsToken:    metricsToken,
		DatabaseURL:     getenvOrFile("JUSTAI_DATABASE_URL", fileValues.DatabaseURL, ""),
		JWTSecret:       jwtSecret,
		JWTIssuer:       getenvOrFile("JUSTAI_JWT_ISSUER", fileValues.JWTIssuer, "justai-backend"),
		JWTAudience:     getenvOrFile("JUSTAI_JWT_AUDIENCE", fileValues.JWTAudience, "justai-web"),
		JWTKeyID:        getenvOrFile("JUSTAI_JWT_KEY_ID", fileValues.JWTKeyID, "v1"),
		EncryptionKey:   encryptionSum[:],
		FrontendOrigins: frontendOrigins(fileValues.FrontendOrigins),
		OIDC: OIDCConfig{
			Issuer:       getenvOrFile("JUSTAI_OIDC_ISSUER", fileValues.OIDC.Issuer, ""),
			ClientID:     getenvOrFile("JUSTAI_OIDC_CLIENT_ID", fileValues.OIDC.ClientID, ""),
			ClientSecret: getenvOrFile("JUSTAI_OIDC_CLIENT_SECRET", fileValues.OIDC.ClientSecret, ""),
			RedirectURL:  getenvOrFile("JUSTAI_OIDC_REDIRECT_URL", fileValues.OIDC.RedirectURL, ""),
		},
		MCPOAuthRedirectURL: mcpOAuthRedirectURL,
		AllowPrivate:        getenvBoolOrFile("JUSTAI_ALLOW_PRIVATE_TARGETS", fileValues.AllowPrivate, false),
		DevSeed:             devSeed,
		SecureCookies:       secureCookies,
		CookieSameSite:      cookieSameSite,
		CookieDomain:        getenvOrFile("JUSTAI_COOKIE_DOMAIN", fileValues.CookieDomain, ""),
		RepositoryMaxFiles:  repositoryMaxFiles,
		BackupStagingPath:   getenvOrFile("JUSTAI_BACKUP_STAGING_PATH", fileValues.BackupStagingPath, ""),
		Transcription:       transcriptionConfig(fileValues.Transcription),
		CodeRunner:          codeRunner,
		MeetingBot:          meetingBot,
		StreamRelay:         streamRelayConfig(fileValues.StreamRelay),
		StreamRelays:        streamRelays,
		PublicURL:           publicURL,
		SMTP:                smtp,
	}, nil
}

func smtpConfig(values fileSMTPConfig) (SMTPConfig, error) {
	result := SMTPConfig{
		Host:     getenvOrFile("JUSTAI_SMTP_HOST", values.Host, ""),
		Port:     intOrFile("JUSTAI_SMTP_PORT", values.Port, 587),
		Username: getenvOrFile("JUSTAI_SMTP_USERNAME", values.Username, ""),
		Password: getenvOrFile("JUSTAI_SMTP_PASSWORD", values.Password, ""),
		From:     getenvOrFile("JUSTAI_SMTP_FROM", values.From, ""),
		Security: strings.ToLower(getenvOrFile("JUSTAI_SMTP_SECURITY", values.Security, "starttls")),
	}
	if result.Host == "" {
		return SMTPConfig{}, nil
	}
	if err := ValidateSMTP(result); err != nil {
		return SMTPConfig{}, err
	}
	return result, nil
}

// ValidateSMTP checks an SMTP setup, from the configuration or from the admin settings.
func ValidateSMTP(result SMTPConfig) error {
	if strings.TrimSpace(result.Host) == "" || strings.ContainsAny(result.Host, " /\\\r\n") {
		return fmt.Errorf("the SMTP host is required and must be a host name")
	}
	if result.Port < 1 || result.Port > 65535 {
		return fmt.Errorf("the SMTP port must be between 1 and 65535")
	}
	if result.Security != "starttls" && result.Security != "tls" && result.Security != "none" {
		return fmt.Errorf("the SMTP security must be starttls, tls or none")
	}
	if _, err := mail.ParseAddress(result.From); err != nil {
		return fmt.Errorf("the sender must be an e-mail address, for example JustAI <justai@example.org>")
	}
	return nil
}

func streamRelayConfig(v fileStreamRelayConfig) StreamRelayConfig {
	return StreamRelayConfig{Name: strings.TrimSpace(v.Name), URL: strings.TrimRight(strings.TrimSpace(v.URL), "/"), Token: strings.TrimSpace(v.Token), TokenFile: strings.TrimSpace(v.TokenFile)}
}

func streamRelayConfigs(values []fileStreamRelayConfig) []StreamRelayConfig {
	var out []StreamRelayConfig
	for _, v := range values {
		out = append(out, streamRelayConfig(v))
	}
	return out
}

// ParseStreamRelays parses JUSTAI_STREAM_RELAYS: comma- or newline-separated
// "name=https://origin|/path/to/token_file" entries. The "name=" prefix is
// optional (the host is used). Tokens are always read from files.
func ParseStreamRelays(raw string) ([]StreamRelayConfig, error) {
	var out []StreamRelayConfig
	for _, entry := range strings.FieldsFunc(raw, func(r rune) bool { return r == ',' || r == '\n' || r == '\r' }) {
		entry = strings.TrimSpace(entry)
		name := ""
		if !strings.HasPrefix(entry, "https://") {
			var found bool
			if name, entry, found = strings.Cut(entry, "="); !found {
				return nil, fmt.Errorf("JUSTAI_STREAM_RELAYS entries must look like name=https://host|/path/to/token")
			}
		}
		origin, tokenFile, found := strings.Cut(entry, "|")
		origin, tokenFile = strings.TrimSpace(origin), strings.TrimSpace(tokenFile)
		if !found || origin == "" || tokenFile == "" {
			return nil, fmt.Errorf("JUSTAI_STREAM_RELAYS entries must look like name=https://host|/path/to/token")
		}
		out = append(out, StreamRelayConfig{Name: strings.TrimSpace(name), URL: strings.TrimRight(origin, "/"), TokenFile: tokenFile})
	}
	return out, nil
}

func codeRunnerConfig(values fileCodeRunnerConfig) (CodeRunnerConfig, error) {
	result := CodeRunnerConfig{
		URL:   strings.TrimRight(getenvOrFile("JUSTAI_CODE_RUNNER_URL", values.URL, ""), "/"),
		Token: getenvOrFile("JUSTAI_CODE_RUNNER_TOKEN", values.Token, ""),
	}
	if result.URL == "" {
		return CodeRunnerConfig{}, nil
	}
	parsed, err := url.Parse(result.URL)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return CodeRunnerConfig{}, fmt.Errorf("JUSTAI_CODE_RUNNER_URL must be an absolute http(s) URL")
	}
	if len(result.Token) < 16 {
		return CodeRunnerConfig{}, fmt.Errorf("JUSTAI_CODE_RUNNER_TOKEN must be at least 16 characters when the code runner is enabled")
	}
	return result, nil
}

func meetingBotConfig(values fileMeetingBotConfig) (MeetingBotConfig, error) {
	result := MeetingBotConfig{
		URL:   strings.TrimRight(getenvOrFile("JUSTAI_MEETING_BOT_URL", values.URL, ""), "/"),
		Token: getenvOrFile("JUSTAI_MEETING_BOT_TOKEN", values.Token, ""),
	}
	if result.URL == "" {
		return MeetingBotConfig{}, nil
	}
	parsed, err := url.Parse(result.URL)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return MeetingBotConfig{}, fmt.Errorf("JUSTAI_MEETING_BOT_URL must be an absolute http(s) URL")
	}
	if len(result.Token) < 16 {
		return MeetingBotConfig{}, fmt.Errorf("JUSTAI_MEETING_BOT_TOKEN must be at least 16 characters when the meeting bot is enabled")
	}
	return result, nil
}

func transcriptionConfig(values fileTranscriptionConfig) TranscriptionConfig {
	result := TranscriptionConfig{
		StorageDriver:                    getenvOrFile("JUSTAI_TRANSCRIPTION_STORAGE_DRIVER", values.StorageDriver, "local"),
		LocalStoragePath:                 getenvOrFile("JUSTAI_TRANSCRIPTION_LOCAL_STORAGE_PATH", values.LocalStoragePath, "./data/transcription"),
		S3Endpoint:                       getenvOrFile("JUSTAI_TRANSCRIPTION_S3_ENDPOINT", values.S3Endpoint, ""),
		S3ProcessingEndpoint:             getenvOrFile("JUSTAI_TRANSCRIPTION_S3_PROCESSING_ENDPOINT", values.S3ProcessingEndpoint, ""),
		S3Region:                         getenvOrFile("JUSTAI_TRANSCRIPTION_S3_REGION", values.S3Region, "us-east-1"),
		S3Bucket:                         getenvOrFile("JUSTAI_TRANSCRIPTION_S3_BUCKET", values.S3Bucket, ""),
		S3AccessKey:                      getenvOrFile("JUSTAI_TRANSCRIPTION_S3_ACCESS_KEY", values.S3AccessKey, ""),
		S3SecretKey:                      getenvOrFile("JUSTAI_TRANSCRIPTION_S3_SECRET_KEY", values.S3SecretKey, ""),
		AudioRetentionDays:               values.AudioRetentionDays,
		DiarizationWindow:                values.DiarizationWindow,
		DiarizationOverlap:               values.DiarizationOverlap,
		StreamingChunkMs:                 values.StreamingChunkMs,
		StreamingOverlapMs:               values.StreamingOverlapMs,
		StreamingPromptChars:             values.StreamingPromptChars,
		VideoTranscriptionChunkMs:        values.VideoTranscriptionChunkMs,
		VideoTranscriptionOverlapMs:      values.VideoTranscriptionOverlapMs,
		VideoTranscriptionWorkers:        values.VideoTranscriptionWorkers,
		VideoTranscriptionWorkerCapacity: intOrFile("JUSTAI_TRANSCRIPTION_VIDEO_WORKER_CAPACITY", values.VideoTranscriptionWorkerCapacity, 2),
		MaxSessionHours:                  values.MaxSessionHours,
		VideoUploadMaxBytes:              int64OrFile("JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_MAX_BYTES", values.VideoUploadMaxBytes, 5*1024*1024*1024),
		VideoUploadPartBytes:             int64OrFile("JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_PART_BYTES", values.VideoUploadPartBytes, 16*1024*1024),
		VideoMaxDurationHours:            intOrFile("JUSTAI_TRANSCRIPTION_VIDEO_MAX_DURATION_HOURS", values.VideoMaxDurationHours, 4),
		LiveStreamReconnectSeconds:       intOrFile("JUSTAI_TRANSCRIPTION_LIVE_STREAM_RECONNECT_SECONDS", values.LiveStreamReconnectSeconds, 5),
	}
	if result.AudioRetentionDays <= 0 {
		result.AudioRetentionDays = 30
	}
	if result.DiarizationWindow <= 0 {
		result.DiarizationWindow = 30
	}
	if result.DiarizationOverlap <= 0 || result.DiarizationOverlap >= result.DiarizationWindow {
		result.DiarizationOverlap = 5
	}
	if result.StreamingChunkMs <= 0 {
		result.StreamingChunkMs = 2500
	}
	if result.StreamingOverlapMs <= 0 || result.StreamingOverlapMs >= result.StreamingChunkMs {
		result.StreamingOverlapMs = 500
	}
	if result.StreamingPromptChars <= 0 {
		result.StreamingPromptChars = 160
	}
	if result.VideoTranscriptionChunkMs <= 0 {
		result.VideoTranscriptionChunkMs = 10 * 60 * 1000
	}
	if result.VideoTranscriptionOverlapMs <= 0 || result.VideoTranscriptionOverlapMs >= result.VideoTranscriptionChunkMs {
		result.VideoTranscriptionOverlapMs = 5 * 1000
	}
	if result.VideoTranscriptionWorkers <= 0 {
		result.VideoTranscriptionWorkers = 3
	}
	if result.VideoTranscriptionWorkers > 8 {
		result.VideoTranscriptionWorkers = 8
	}
	if result.VideoTranscriptionWorkerCapacity <= 0 {
		result.VideoTranscriptionWorkerCapacity = 2
	}
	if result.VideoTranscriptionWorkerCapacity > 16 {
		result.VideoTranscriptionWorkerCapacity = 16
	}
	if result.MaxSessionHours <= 0 {
		result.MaxSessionHours = 8
	}
	if result.VideoUploadMaxBytes <= 0 {
		result.VideoUploadMaxBytes = 5 * 1024 * 1024 * 1024
	}
	if result.VideoUploadPartBytes < 5*1024*1024 {
		result.VideoUploadPartBytes = 16 * 1024 * 1024
	}
	if result.VideoMaxDurationHours <= 0 {
		result.VideoMaxDurationHours = 4
	}
	if result.LiveStreamReconnectSeconds <= 0 {
		result.LiveStreamReconnectSeconds = 5
	}
	if result.LiveStreamReconnectSeconds > 60 {
		result.LiveStreamReconnectSeconds = 60
	}
	if result.StorageDriver != "s3" {
		result.StorageDriver = "local"
	}
	envSet := func(key string) bool { return strings.TrimSpace(os.Getenv(key)) != "" }
	result.Pinned = map[string]bool{
		"audioRetentionDays":         values.AudioRetentionDays != 0,
		"maxSessionHours":            values.MaxSessionHours != 0,
		"videoUploadMaxBytes":        values.VideoUploadMaxBytes != 0 || envSet("JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_MAX_BYTES"),
		"videoMaxDurationHours":      values.VideoMaxDurationHours != 0 || envSet("JUSTAI_TRANSCRIPTION_VIDEO_MAX_DURATION_HOURS"),
		"liveStreamReconnectSeconds": values.LiveStreamReconnectSeconds != 0 || envSet("JUSTAI_TRANSCRIPTION_LIVE_STREAM_RECONNECT_SECONDS"),
	}
	return result
}

func readFileConfig(configPath string) (fileConfig, error) {
	if strings.TrimSpace(configPath) == "" {
		return fileConfig{}, nil
	}

	data, err := os.ReadFile(configPath)
	if err != nil {
		return fileConfig{}, fmt.Errorf("read config file %q: %w", configPath, err)
	}
	var values fileConfig
	if err := yaml.Unmarshal(data, &values); err != nil {
		return fileConfig{}, fmt.Errorf("parse config file %q: %w", configPath, err)
	}
	return values, nil
}

func frontendOrigins(fileValues []string) []string {
	if value := strings.TrimSpace(os.Getenv("JUSTAI_FRONTEND_ORIGINS")); value != "" {
		return splitCSV(value)
	}
	if len(fileValues) > 0 {
		return append([]string(nil), fileValues...)
	}
	return []string{"http://localhost:3000"}
}

func (c Config) OIDCEnabled() bool {
	return c.OIDC.Issuer != "" && c.OIDC.ClientID != "" && c.OIDC.ClientSecret != "" && c.OIDC.RedirectURL != ""
}

func (c Config) Address() string {
	if strings.HasPrefix(c.Port, ":") {
		return c.Port
	}
	return fmt.Sprintf(":%s", c.Port)
}

func getenvOrFile(key, fileValue, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	if value := strings.TrimSpace(fileValue); value != "" {
		return value
	}
	return fallback
}

func getenvBoolOrFile(key string, fileValue *bool, fallback bool) bool {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		parsed, err := strconv.ParseBool(value)
		if err == nil {
			return parsed
		}
		return fallback
	}
	if fileValue != nil {
		return *fileValue
	}
	return fallback
}

func intOrFile(key string, fileValue, fallback int) int {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		parsed, err := strconv.Atoi(value)
		if err == nil {
			return parsed
		}
	}
	if fileValue != 0 {
		return fileValue
	}
	return fallback
}

func int64OrFile(key string, fileValue, fallback int64) int64 {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		parsed, err := strconv.ParseInt(value, 10, 64)
		if err == nil {
			return parsed
		}
	}
	if fileValue != 0 {
		return fileValue
	}
	return fallback
}

func isDevelopmentSecret(value string) bool {
	normalized := strings.ToLower(strings.TrimSpace(value))
	for _, marker := range []string{"justai-local", "change-me", "replace-with", "development", "dev-secret", "test-secret"} {
		if strings.Contains(normalized, marker) {
			return true
		}
	}
	return false
}

func splitCSV(value string) []string {
	parts := strings.Split(value, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}

func BasicAuthHeader(value string) string {
	return "Basic " + base64.StdEncoding.EncodeToString([]byte(value))
}
