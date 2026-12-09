# API access

The OpenAI-compatible API lets you use JustAI from scripts, IDE plugins and tools
such as n8n, Continue or Open WebUI – anything that speaks the OpenAI API.
Requests run as you, use your workspace's models and count toward your monthly
usage limit.

API access is an optional module. When it is off, **Profile → API** says so; a
platform admin can turn it on under **Platform admin → Controls → API access**.

## Create a token {#tokens}

1. Open **Profile → API** and choose **Create token**.
2. Give the token a name you will recognize later, for example "n8n".
3. Choose when it expires: after 30 days, 90 days, one year or never.
4. Copy the token. It is shown **only this once**; JustAI keeps only a
   fingerprint of it.

A token belongs to the workspace that is active when you create it. For another
workspace, switch to it first and create a token there.

Treat a token like a password: keep it in your tool's credential store or a
password manager, not in code or a chat. When you no longer need it, or it may
have leaked, choose **Revoke**; it stops working immediately.

A token also stops working when it expires, when you leave the workspace, when
your account is suspended, or when a platform admin signs you out everywhere.

## Usage and log {#usage}

The list under **Profile → API** shows each token's requests, tokens and errors
over the last 30 days. **Usage** opens the details:

- **Requests, tokens and errors** per day
- **Models** the token used
- **Clients:** from which addresses and with which programs (for example
  `OpenAI/Python`, `n8n`) the token was used – so you notice when it turns up
  somewhere it should not
- **Usage log:** every request with its time, model, outcome, tokens and
  duration, including refused ones (for example because of the usage limit).
  Entries are deleted after 180 days.
- **History:** when the token was created and revoked, and whether you or a
  platform admin revoked it

Revoked tokens stay visible under **Revoked tokens** for 90 days so you can still
review their usage. Platform admins see the same information for every token on
the platform.

## Connect {#connect}

Enter two values in your tool:

- **Base URL:** the address shown under **Profile → API**, for example
  `https://justai.example.org/api/v1/openai`
- **API key:** your token (it starts with `jai_`)

Example with `curl`:

```bash
curl https://justai.example.org/api/v1/openai/chat/completions \
  -H "Authorization: Bearer $JUSTAI_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model": "default", "messages": [{"role": "user", "content": "Hello!"}]}'
```

Example with the OpenAI SDK for Python:

```python
from openai import OpenAI

client = OpenAI(base_url="https://justai.example.org/api/v1/openai", api_key="jai_…")
answer = client.chat.completions.create(
    model="default",
    messages=[{"role": "user", "content": "Summarize this text: …"}],
)
print(answer.choices[0].message.content)
```

## Choose a model {#models}

- `default` uses your workspace's default model – the same as in the chat.
- `GET /models` lists every model you can use as `<endpoint>/<model>`, for
  example `litellm/gpt-4o`.
- A name without an endpoint, such as `gpt-4o`, goes to your workspace's default
  endpoint.

## What is supported

- `GET /models` and `GET /models/{id}`
- `POST /chat/completions` with and without streaming (`stream: true`), including
  `stream_options.include_usage`
- System, user and assistant messages; images as base64 data URLs for models
  with vision
- `temperature` and `max_tokens` or `max_completion_tokens` (lower only; an
  output limit the admin set on the endpoint still applies)

Tool calling (`tools`), several answers (`n > 1`), embeddings and images from
external addresses are not supported. JustAI refuses such requests with a clear
error.

## Limits

- Each token can make at most 120 requests per minute.
- You can have up to 25 active tokens.
- Once your monthly usage limit is reached, the API answers with the error
  `usage_limit_reached` (HTTP 429) until the limit resets or is raised. You can
  see your usage under **Profile → Usage**.
