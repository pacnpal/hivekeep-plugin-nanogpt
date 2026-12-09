# Documented endpoint index

Snapshot: 2026-12-09. This index has 277 method/path operations, including aliases and dynamic route templates. Every row is callable through the request dispatcher and SDK; bridge paths add `/api/plugin-hooks/nanogpt` before the listed path. Named tool identifiers add `plugin_nanogpt_` before the tool column.

Auth: `apiKey` = inference credential; `management` = scoped management token; `session` = complete explicit Cookie header; `none` = public. Optional auth is shown alongside the default. Model/account limits still apply.

The default origins are `api` → `https://api.nano-gpt.com` and `web` → `https://nano-gpt.com`. See `src/endpoints.json` for required headers, request content types, path encodings, scopes and notes.

## account (13)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_invitations_create` | POST | `/api/invitations/create` | web / apiKey | `post_invitations_create` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_user_model_visibility` | GET | `/api/user/model-visibility` | web / session | `get_user_model_visibility` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) |
| `post_user_model_visibility` | POST | `/api/user/model-visibility` | web / session | `post_user_model_visibility` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) |
| `delete_user_provider_keys` | DELETE | `/api/user/provider-keys` | web / apiKey | `delete_user_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `get_user_provider_keys` | GET | `/api/user/provider-keys` | web / apiKey | `get_user_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `patch_user_provider_keys` | PATCH | `/api/user/provider-keys` | web / apiKey | `patch_user_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `post_user_provider_keys` | POST | `/api/user/provider-keys` | web / session | `post_user_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `patch_user_provider_keys_session` | PATCH | `/api/user/provider-keys/session` | web / session | `patch_user_provider_keys_session` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `delete_user_provider_preferences` | DELETE | `/api/user/provider-preferences` | web / apiKey | `delete_user_provider_preferences` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_user_provider_preferences` | GET | `/api/user/provider-preferences` | web / apiKey | `get_user_provider_preferences` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `patch_user_provider_preferences` | PATCH | `/api/user/provider-preferences` | web / apiKey | `patch_user_provider_preferences` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_user_voice_ids` | GET | `/api/user/voice-ids` | web / session | `get_user_voice_ids` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/voice-cloning) |
| `post_user_voice_ids` | POST | `/api/user/voice-ids` | web / session | `post_user_voice_ids` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/voice-cloning) |

## audio (7)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_transcribe` | POST | `/api/transcribe` | api / apiKey | `post_transcribe` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_transcribe_status` | POST | `/api/transcribe/status` | api / apiKey | `post_transcribe_status` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_tts` | POST | `/api/tts` | api / apiKey | `post_tts` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_tts_status` | GET | `/api/tts/status` | api / apiKey | `get_tts_status` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/tts-status) |
| `get_v1_audio_models` | GET | `/api/v1/audio-models` | api / none (optional API key) | `get_v1_audio_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/audio-models) |
| `post_v1_audio_speech` | POST | `/api/v1/audio/speech` | api / apiKey | `post_v1_audio_speech` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/speech) |
| `post_v1_audio_transcriptions` | POST | `/api/v1/audio/transcriptions` | api / apiKey | `post_v1_audio_transcriptions` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/audio-transcriptions) |

## auth (11)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_well_known_oauth_authorization_server` | GET | `/.well-known/oauth-authorization-server` | web / none | `get_well_known_oauth_authorization_server` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `get_well_known_oauth_protected_resource` | GET | `/.well-known/oauth-protected-resource` | web / none | `get_well_known_oauth_protected_resource` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `post_cli_login_poll` | POST | `/api/cli-login/poll` | web / none | `post_cli_login_poll` | [Reference](https://docs.nano-gpt.com/integrations/cli-login) |
| `post_cli_login_start` | POST | `/api/cli-login/start` | web / none | `post_cli_login_start` | [Reference](https://docs.nano-gpt.com/integrations/cli-login) |
| `post_v1_auth_keys` | POST | `/api/v1/auth/keys` | web / none | `post_v1_auth_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `post_v1_auth_keys_code` | POST | `/api/v1/auth/keys/code` | web / apiKey | `post_v1_auth_keys_code` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `get_auth` | GET | `/auth` | web / none | `get_auth` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `get_auth_md` | GET | `/auth.md` | web / none | `get_auth_md` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `get_oauth_authorize` | GET | `/oauth/authorize` | web / none | `get_oauth_authorize` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `post_oauth_register` | POST | `/oauth/register` | web / none | `post_oauth_register` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |
| `post_oauth_token` | POST | `/oauth/token` | web / none | `post_oauth_token` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) |

## batches (5)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_batches` | GET | `/api/v1/batches` | api / apiKey | `get_v1_batches` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `post_v1_batches` | POST | `/api/v1/batches` | api / apiKey | `post_v1_batches` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `delete_v1_batches_batch_id` | DELETE | `/api/v1/batches/{batch_id}` | api / apiKey | `delete_v1_batches_batch_id` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `get_v1_batches_batch_id` | GET | `/api/v1/batches/{batch_id}` | api / apiKey | `get_v1_batches_batch_id` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `post_v1_batches_batch_id_cancel` | POST | `/api/v1/batches/{batch_id}/cancel` | api / apiKey | `post_v1_batches_batch_id_cancel` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |

## characters (9)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_character_models` | GET | `/api/v1/character-models` | api / none (optional API key) | `get_v1_character_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/character-models) |
| `get_v1_characters` | GET | `/api/v1/characters` | api / none (optional API key) | `get_v1_characters` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `post_v1_characters` | POST | `/api/v1/characters` | api / apiKey | `post_v1_characters` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `get_v1_characters_mine` | GET | `/api/v1/characters/mine` | api / apiKey | `get_v1_characters_mine` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `delete_v1_characters_idOrSlug` | DELETE | `/api/v1/characters/{idOrSlug}` | api / apiKey | `delete_v1_characters_idorslug` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `get_v1_characters_idOrSlug` | GET | `/api/v1/characters/{idOrSlug}` | api / none (optional API key) | `get_v1_characters_idorslug` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `patch_v1_characters_idOrSlug` | PATCH | `/api/v1/characters/{idOrSlug}` | api / apiKey | `patch_v1_characters_idorslug` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `post_v1_characters_idOrSlug_report` | POST | `/api/v1/characters/{idOrSlug}/report` | api / apiKey | `post_v1_characters_idorslug_report` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |
| `put_v1_characters_idOrSlug_review` | PUT | `/api/v1/characters/{idOrSlug}/review` | api / apiKey | `put_v1_characters_idorslug_review` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/characters) |

## chat (6)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_subscription_v1_chat_completions` | POST | `/api/subscription/v1/chat/completions` | api / apiKey | `post_subscription_v1_chat_completions` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) |
| `post_talk_to_gpt` | POST | `/api/talk-to-gpt` | api / apiKey | `post_talk_to_gpt` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_chat_completions` | POST | `/api/v1/chat/completions` | api / apiKey (optional API key) | `post_v1_chat_completions` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_completions` | POST | `/api/v1/completions` | api / apiKey | `post_v1_completions` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1legacy_chat_completions` | POST | `/api/v1legacy/chat/completions` | api / apiKey | `post_v1legacy_chat_completions` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) |
| `post_v1thinking_chat_completions` | POST | `/api/v1thinking/chat/completions` | api / apiKey | `post_v1thinking_chat_completions` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) |

## data (57)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_scrape_urls` | POST | `/api/scrape-urls` | api / apiKey | `post_scrape_urls` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data` | GET | `/api/v1/data` | api / apiKey | `get_v1_data` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data` | POST | `/api/v1/data` | api / apiKey | `post_v1_data` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_endpoints` | GET | `/api/v1/data/endpoints` | api / apiKey | `get_v1_data_endpoints` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_firecrawl` | GET | `/api/v1/data/firecrawl` | api / none (optional API key) | `get_v1_data_firecrawl` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_firecrawl` | POST | `/api/v1/data/firecrawl` | api / apiKey | `post_v1_data_firecrawl` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_combined_find` | GET | `/api/v1/data/hunter/combined/find` | api / apiKey | `get_v1_data_hunter_combined_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_combined_find` | POST | `/api/v1/data/hunter/combined/find` | api / apiKey | `post_v1_data_hunter_combined_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_companies_find` | GET | `/api/v1/data/hunter/companies/find` | api / apiKey | `get_v1_data_hunter_companies_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_companies_find` | POST | `/api/v1/data/hunter/companies/find` | api / apiKey | `post_v1_data_hunter_companies_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_discover` | GET | `/api/v1/data/hunter/discover` | api / none (optional API key) | `get_v1_data_hunter_discover` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_discover` | POST | `/api/v1/data/hunter/discover` | api / apiKey | `post_v1_data_hunter_discover` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_domain_search` | GET | `/api/v1/data/hunter/domain-search` | api / apiKey | `get_v1_data_hunter_domain_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_domain_search` | POST | `/api/v1/data/hunter/domain-search` | api / apiKey | `post_v1_data_hunter_domain_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_email_count` | GET | `/api/v1/data/hunter/email-count` | api / apiKey | `get_v1_data_hunter_email_count` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_email_count` | POST | `/api/v1/data/hunter/email-count` | api / apiKey | `post_v1_data_hunter_email_count` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_email_finder` | GET | `/api/v1/data/hunter/email-finder` | api / apiKey | `get_v1_data_hunter_email_finder` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_email_finder` | POST | `/api/v1/data/hunter/email-finder` | api / apiKey | `post_v1_data_hunter_email_finder` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_email_verifier` | GET | `/api/v1/data/hunter/email-verifier` | api / apiKey | `get_v1_data_hunter_email_verifier` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_email_verifier` | POST | `/api/v1/data/hunter/email-verifier` | api / apiKey | `post_v1_data_hunter_email_verifier` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_people_find` | GET | `/api/v1/data/hunter/people/find` | api / apiKey | `get_v1_data_hunter_people_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_hunter_people_find` | POST | `/api/v1/data/hunter/people/find` | api / apiKey | `post_v1_data_hunter_people_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_hunter_path` | GET | `/api/v1/data/hunter/{path}` | api / apiKey | `get_v1_data_hunter_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `post_v1_data_hunter_path` | POST | `/api/v1/data/hunter/{path}` | api / apiKey | `post_v1_data_hunter_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `get_v1_data_url_scrape` | GET | `/api/v1/data/url/scrape` | api / none (optional API key) | `get_v1_data_url_scrape` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_url_scrape` | POST | `/api/v1/data/url/scrape` | api / apiKey | `post_v1_data_url_scrape` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_web_search` | GET | `/api/v1/data/web/search` | api / none (optional API key) | `get_v1_data_web_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_web_search` | POST | `/api/v1/data/web/search` | api / apiKey | `post_v1_data_web_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_x` | GET | `/api/v1/data/x` | api / apiKey | `get_v1_data_x` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_x` | POST | `/api/v1/data/x` | api / apiKey | `post_v1_data_x` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_data_x_path` | GET | `/api/v1/data/x/{path}` | api / apiKey | `get_v1_data_x_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_data_x_path` | POST | `/api/v1/data/x/{path}` | api / apiKey | `post_v1_data_x_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_firecrawl` | POST | `/api/v1/firecrawl` | api / apiKey | `post_v1_firecrawl` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter` | GET | `/api/v1/hunter` | api / apiKey | `get_v1_hunter` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `post_v1_hunter` | POST | `/api/v1/hunter` | api / apiKey | `post_v1_hunter` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `get_v1_hunter_combined_find` | GET | `/api/v1/hunter/combined/find` | api / apiKey | `get_v1_hunter_combined_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_combined_find` | POST | `/api/v1/hunter/combined/find` | api / apiKey | `post_v1_hunter_combined_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_companies_find` | GET | `/api/v1/hunter/companies/find` | api / apiKey | `get_v1_hunter_companies_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_companies_find` | POST | `/api/v1/hunter/companies/find` | api / apiKey | `post_v1_hunter_companies_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_discover` | POST | `/api/v1/hunter/discover` | api / apiKey | `post_v1_hunter_discover` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_domain_search` | GET | `/api/v1/hunter/domain-search` | api / apiKey | `get_v1_hunter_domain_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_domain_search` | POST | `/api/v1/hunter/domain-search` | api / apiKey | `post_v1_hunter_domain_search` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_email_count` | GET | `/api/v1/hunter/email-count` | api / apiKey | `get_v1_hunter_email_count` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_email_count` | POST | `/api/v1/hunter/email-count` | api / apiKey | `post_v1_hunter_email_count` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_email_finder` | GET | `/api/v1/hunter/email-finder` | api / apiKey | `get_v1_hunter_email_finder` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_email_finder` | POST | `/api/v1/hunter/email-finder` | api / apiKey | `post_v1_hunter_email_finder` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_email_verifier` | GET | `/api/v1/hunter/email-verifier` | api / apiKey | `get_v1_hunter_email_verifier` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_email_verifier` | POST | `/api/v1/hunter/email-verifier` | api / apiKey | `post_v1_hunter_email_verifier` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_people_find` | GET | `/api/v1/hunter/people/find` | api / apiKey | `get_v1_hunter_people_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_hunter_people_find` | POST | `/api/v1/hunter/people/find` | api / apiKey | `post_v1_hunter_people_find` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_hunter_path` | GET | `/api/v1/hunter/{path}` | api / apiKey | `get_v1_hunter_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `post_v1_hunter_path` | POST | `/api/v1/hunter/{path}` | api / apiKey | `post_v1_hunter_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) |
| `get_v1_x` | GET | `/api/v1/x` | api / apiKey | `get_v1_x` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_x` | POST | `/api/v1/x` | api / apiKey | `post_v1_x` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `get_v1_x_path` | GET | `/api/v1/x/{path}` | api / apiKey | `get_v1_x_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_v1_x_path` | POST | `/api/v1/x/{path}` | api / apiKey | `post_v1_x_path` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |
| `post_web` | POST | `/api/web` | api / apiKey | `post_web` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/data-api) |

## decisions (3)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_decision_models` | GET | `/api/v1/decision-models` | api / apiKey | `get_v1_decision_models` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_decisions` | POST | `/api/v1/decisions` | api / apiKey | `post_v1_decisions` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_systemone` | POST | `/api/v1/systemone` | api / apiKey | `post_v1_systemone` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## detection (3)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_v1_ai_detection` | POST | `/api/v1/ai-detection` | api / apiKey | `post_v1_ai_detection` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection) |
| `post_v1_ai_detection_image` | POST | `/api/v1/ai-detection/image` | web / apiKey | `post_v1_ai_detection_image` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection-image) |
| `post_v1_ai_detection_video` | POST | `/api/v1/ai-detection/video` | web / apiKey | `post_v1_ai_detection_video` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection-video) |

## embeddings (2)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_embedding_models` | GET | `/api/v1/embedding-models` | api / none (optional API key) | `get_v1_embedding_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/embedding-models) |
| `post_v1_embeddings` | POST | `/api/v1/embeddings` | api / apiKey | `post_v1_embeddings` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## evals (29)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_evals` | GET | `/api/v1/evals` | api / apiKey | `get_v1_evals` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals` | POST | `/api/v1/evals` | api / apiKey | `post_v1_evals` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_dashboard` | GET | `/api/v1/evals/dashboard` | api / apiKey | `get_v1_evals_dashboard` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_datasets` | GET | `/api/v1/evals/datasets` | api / apiKey | `get_v1_evals_datasets` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_datasets` | POST | `/api/v1/evals/datasets` | api / apiKey | `post_v1_evals_datasets` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `delete_v1_evals_datasets_dataset_id` | DELETE | `/api/v1/evals/datasets/{dataset_id}` | api / apiKey | `delete_v1_evals_datasets_dataset_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_datasets_dataset_id` | GET | `/api/v1/evals/datasets/{dataset_id}` | api / apiKey | `get_v1_evals_datasets_dataset_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_datasets_dataset_id_versions` | GET | `/api/v1/evals/datasets/{dataset_id}/versions` | api / apiKey | `get_v1_evals_datasets_dataset_id_versions` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_datasets_dataset_id_versions` | POST | `/api/v1/evals/datasets/{dataset_id}/versions` | api / apiKey | `post_v1_evals_datasets_dataset_id_versions` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_experiments` | GET | `/api/v1/evals/experiments` | api / apiKey | `get_v1_evals_experiments` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_experiments` | POST | `/api/v1/evals/experiments` | api / apiKey | `post_v1_evals_experiments` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_experiments_experiment_id` | GET | `/api/v1/evals/experiments/{experiment_id}` | api / apiKey | `get_v1_evals_experiments_experiment_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_experiments_experiment_id_cancel` | POST | `/api/v1/evals/experiments/{experiment_id}/cancel` | api / apiKey | `post_v1_evals_experiments_experiment_id_cancel` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_experiments_experiment_id_output_items` | GET | `/api/v1/evals/experiments/{experiment_id}/output_items` | api / apiKey | `get_v1_evals_experiments_experiment_id_o_5b4c8b8b` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_experiments_experiment_id_rerun` | POST | `/api/v1/evals/experiments/{experiment_id}/rerun` | api / apiKey | `post_v1_evals_experiments_experiment_id_rerun` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_projects` | GET | `/api/v1/evals/projects` | api / apiKey | `get_v1_evals_projects` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_projects` | POST | `/api/v1/evals/projects` | api / apiKey | `post_v1_evals_projects` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `delete_v1_evals_projects_project_id` | DELETE | `/api/v1/evals/projects/{project_id}` | api / apiKey | `delete_v1_evals_projects_project_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_projects_project_id` | GET | `/api/v1/evals/projects/{project_id}` | api / apiKey | `get_v1_evals_projects_project_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `patch_v1_evals_projects_project_id` | PATCH | `/api/v1/evals/projects/{project_id}` | api / apiKey | `patch_v1_evals_projects_project_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_scorers` | GET | `/api/v1/evals/scorers` | api / apiKey | `get_v1_evals_scorers` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_scorers` | POST | `/api/v1/evals/scorers` | api / apiKey | `post_v1_evals_scorers` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `delete_v1_evals_scorers_scorer_id` | DELETE | `/api/v1/evals/scorers/{scorer_id}` | api / apiKey | `delete_v1_evals_scorers_scorer_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_scorers_scorer_id` | GET | `/api/v1/evals/scorers/{scorer_id}` | api / apiKey | `get_v1_evals_scorers_scorer_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_traces` | GET | `/api/v1/evals/traces` | api / apiKey | `get_v1_evals_traces` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_traces_trace_id` | GET | `/api/v1/evals/traces/{trace_id}` | api / apiKey | `get_v1_evals_traces_trace_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `post_v1_evals_eval_id_runs` | POST | `/api/v1/evals/{eval_id}/runs` | api / apiKey | `post_v1_evals_eval_id_runs` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_eval_id_runs_run_id` | GET | `/api/v1/evals/{eval_id}/runs/{run_id}` | api / apiKey | `get_v1_evals_eval_id_runs_run_id` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |
| `get_v1_evals_eval_id_runs_run_id_output_items` | GET | `/api/v1/evals/{eval_id}/runs/{run_id}/output_items` | api / apiKey | `get_v1_evals_eval_id_runs_run_id_output_items` | [Reference](https://docs.nano-gpt.com/api-reference/evals) |

## feedback (2)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_v1_feedback` | POST | `/api/v1/feedback` | api / apiKey | `post_v1_feedback` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_feedback_id` | GET | `/api/v1/feedback/{id}` | api / apiKey | `get_v1_feedback_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## files (5)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_files` | GET | `/api/v1/files` | api / apiKey | `get_v1_files` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `post_v1_files` | POST | `/api/v1/files` | api / apiKey | `post_v1_files` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `delete_v1_files_file_id` | DELETE | `/api/v1/files/{file_id}` | api / apiKey | `delete_v1_files_file_id` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `get_v1_files_file_id` | GET | `/api/v1/files/{file_id}` | api / apiKey | `get_v1_files_file_id` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `get_v1_files_file_id_content` | GET | `/api/v1/files/{file_id}/content` | api / apiKey | `get_v1_files_file_id_content` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |

## images (8)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_generate_image` | POST | `/api/generate-image` | api / apiKey | `post_generate_image` | [Reference](https://nano-gpt.com/api) |
| `get_v1_image_models` | GET | `/api/v1/image-models` | api / none (optional API key) | `get_v1_image_models` | [Reference](https://docs.nano-gpt.com/api-reference/image-generation) |
| `post_v1_images` | POST | `/api/v1/images` | api / apiKey | `post_v1_images` | [Reference](https://docs.nano-gpt.com/api-reference/image-generation) |
| `post_v1_images_edit` | POST | `/api/v1/images/edit` | api / apiKey | `post_v1_images_edit` | [Reference](https://docs.nano-gpt.com/api-reference/image-generation) |
| `post_v1_images_edits` | POST | `/api/v1/images/edits` | api / apiKey | `post_v1_images_edits` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/image-edits) |
| `post_v1_images_generations` | POST | `/api/v1/images/generations` | api / apiKey (optional API key) | `post_v1_images_generations` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_images_models` | GET | `/api/v1/images/models` | api / none (optional API key) | `get_v1_images_models` | [Reference](https://docs.nano-gpt.com/api-reference/image-generation) |
| `get_v1_images_models_modelId_endpoints` | GET | `/api/v1/images/models/{modelId}/endpoints` | api / none (optional API key) | `get_v1_images_models_modelid_endpoints` | [Reference](https://docs.nano-gpt.com/api-reference/image-generation) |

## inline_batches (4)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_beta_batches` | GET | `/api/beta/batches` | api / apiKey | `get_beta_batches` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `post_beta_batches` | POST | `/api/beta/batches` | api / apiKey | `post_beta_batches` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `get_beta_batches_batch_id` | GET | `/api/beta/batches/{batch_id}` | api / apiKey | `get_beta_batches_batch_id` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |
| `post_beta_batches_batch_id_cancel` | POST | `/api/beta/batches/{batch_id}/cancel` | api / apiKey | `post_beta_batches_batch_id_cancel` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/batches) |

## management (10)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_management_v1_api_keys` | GET | `/api/management/v1/api-keys` | web / management | `get_management_v1_api_keys` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `post_management_v1_api_keys` | POST | `/api/management/v1/api-keys` | web / management | `post_management_v1_api_keys` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `delete_management_v1_api_keys_id` | DELETE | `/api/management/v1/api-keys/{id}` | web / management | `delete_management_v1_api_keys_id` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `get_management_v1_api_keys_id` | GET | `/api/management/v1/api-keys/{id}` | web / management | `get_management_v1_api_keys_id` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `patch_management_v1_api_keys_id` | PATCH | `/api/management/v1/api-keys/{id}` | web / management | `patch_management_v1_api_keys_id` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `get_management_v1_model_presets` | GET | `/api/management/v1/model-presets` | web / management | `get_management_v1_model_presets` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `delete_management_v1_model_presets_name` | DELETE | `/api/management/v1/model-presets/{name}` | web / management | `delete_management_v1_model_presets_name` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `get_management_v1_model_presets_name` | GET | `/api/management/v1/model-presets/{name}` | web / management | `get_management_v1_model_presets_name` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `put_management_v1_model_presets_name` | PUT | `/api/management/v1/model-presets/{name}` | web / management | `put_management_v1_model_presets_name` | [Reference](https://nano-gpt.com/management-openapi.json) |
| `get_management_v1_subscription_usage` | GET | `/api/management/v1/subscription/usage` | web / management | `get_management_v1_subscription_usage` | [Reference](https://nano-gpt.com/management-openapi.json) |

## memory (1)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_v1_memory` | POST | `/api/v1/memory` | api / apiKey | `post_v1_memory` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## message_batches (6)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_messages_batches` | GET | `/api/v1/messages/batches` | api / apiKey | `get_v1_messages_batches` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_messages_batches` | POST | `/api/v1/messages/batches` | api / apiKey | `post_v1_messages_batches` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `delete_v1_messages_batches_id` | DELETE | `/api/v1/messages/batches/{id}` | api / apiKey | `delete_v1_messages_batches_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_messages_batches_id` | GET | `/api/v1/messages/batches/{id}` | api / apiKey | `get_v1_messages_batches_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_messages_batches_id_cancel` | POST | `/api/v1/messages/batches/{id}/cancel` | api / apiKey | `post_v1_messages_batches_id_cancel` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_messages_batches_id_results` | GET | `/api/v1/messages/batches/{id}/results` | api / apiKey | `get_v1_messages_batches_id_results` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## messages (2)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_v1_messages` | POST | `/api/v1/messages` | api / apiKey | `post_v1_messages` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_messages_count_tokens` | POST | `/api/v1/messages/count_tokens` | api / apiKey | `post_v1_messages_count_tokens` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/messages-count-tokens) |

## models (9)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_explore_search` | GET | `/api/explore/search` | api / apiKey | `get_explore_search` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_explore_text_models` | GET | `/api/explore/text-models` | api / apiKey | `get_explore_text_models` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_models` | GET | `/api/models` | api / apiKey | `get_models` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_models_canonicalId_providers` | GET | `/api/models/{canonicalId}/providers` | api / apiKey | `get_models_canonicalid_providers` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_paid_v1_models` | GET | `/api/paid/v1/models` | api / none (optional API key) | `get_paid_v1_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/models) |
| `get_personalized_v1_models` | GET | `/api/personalized/v1/models` | api / apiKey | `get_personalized_v1_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) |
| `get_subscription_v1_models` | GET | `/api/subscription/v1/models` | api / none (optional API key) | `get_subscription_v1_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/models) |
| `get_v1_agent_capabilities` | GET | `/api/v1/agent-capabilities` | api / none (optional API key) | `get_v1_agent_capabilities` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/hosted-tool-search) |
| `get_v1_models` | GET | `/api/v1/models` | api / none (optional API key) | `get_v1_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/models) |

## moderation (3)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_nsfw_image` | POST | `/api/nsfw/image` | api / apiKey | `post_nsfw_image` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_moderation_models` | GET | `/api/v1/moderation-models` | api / apiKey | `get_v1_moderation_models` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_moderations` | POST | `/api/v1/moderations` | api / apiKey | `post_v1_moderations` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## payments (12)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_deposit_create` | POST | `/api/deposit/create` | web / apiKey | `post_deposit_create` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_get_fiat_prices` | GET | `/api/get-fiat-prices` | web / none | `get_get_fiat_prices` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_get_nano_price` | GET | `/api/get-nano-price` | web / none | `get_get_nano_price` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_receive_nano` | POST | `/api/receive-nano` | api / apiKey | `post_receive_nano` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_transaction_create_daimo_ticker` | POST | `/api/transaction/create/daimo/{ticker}` | web / apiKey | `post_transaction_create_daimo_ticker` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_transaction_create_usd` | POST | `/api/transaction/create/usd` | web / apiKey | `post_transaction_create_usd` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_transaction_create_ticker` | POST | `/api/transaction/create/{ticker}` | web / apiKey | `post_transaction_create_ticker` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_transaction_limits_ticker` | GET | `/api/transaction/limits/{ticker}` | web / apiKey | `get_transaction_limits_ticker` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_transaction_status_bnb_txId` | GET | `/api/transaction/status/bnb/{txId}` | web / apiKey | `get_transaction_status_bnb_txid` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_transaction_status_events` | GET | `/api/transaction/status/events` | web / apiKey | `get_transaction_status_events` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_transaction_status_polygon_txId` | GET | `/api/transaction/status/polygon/{txId}` | web / apiKey | `get_transaction_status_polygon_txid` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_transaction_status_ticker_txId` | GET | `/api/transaction/status/{ticker}/{txId}` | web / apiKey | `get_transaction_status_ticker_txid` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## rerank (2)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_v1_rerank` | POST | `/api/v1/rerank` | api / apiKey | `post_v1_rerank` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/rerank) |
| `get_v1_rerank_models` | GET | `/api/v1/rerank-models` | api / apiKey | `get_v1_rerank_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/rerank) |

## responses (4)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_responses` | GET | `/api/v1/responses` | api / apiKey | `get_v1_responses` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_v1_responses` | POST | `/api/v1/responses` | api / apiKey (optional API key) | `post_v1_responses` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `delete_v1_responses_id` | DELETE | `/api/v1/responses/{id}` | api / apiKey | `delete_v1_responses_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_responses_id` | GET | `/api/v1/responses/{id}` | api / apiKey | `get_v1_responses_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## status (1)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_status` | GET | `/api/status` | web / none | `get_status` | [Reference](https://nano-gpt.com/status) |

## teams (40)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_subscription_referral_link` | GET | `/api/subscription/referral-link` | web / session | `get_subscription_referral_link` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams` | GET | `/api/teams` | web / session | `get_teams` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams` | POST | `/api/teams` | web / session | `post_teams` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_invitations_accept` | POST | `/api/teams/invitations/accept` | web / session | `post_teams_invitations_accept` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_invitations_lookup` | GET | `/api/teams/invitations/lookup` | web / none | `get_teams_invitations_lookup` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `delete_teams_join` | DELETE | `/api/teams/join` | web / session | `delete_teams_join` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_join` | POST | `/api/teams/join` | web / session | `post_teams_join` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `delete_teams_teamUuid` | DELETE | `/api/teams/{teamUuid}` | web / session | `delete_teams_teamuuid` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid` | GET | `/api/teams/{teamUuid}` | web / session | `get_teams_teamuuid` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid` | PATCH | `/api/teams/{teamUuid}` | web / session | `patch_teams_teamuuid` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_allowed_models` | GET | `/api/teams/{teamUuid}/allowed-models` | web / session | `get_teams_teamuuid_allowed_models` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_allowed_models` | PATCH | `/api/teams/{teamUuid}/allowed-models` | web / session | `patch_teams_teamuuid_allowed_models` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_byok_settings` | GET | `/api/teams/{teamUuid}/byok-settings` | web / session | `get_teams_teamuuid_byok_settings` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_byok_settings` | PATCH | `/api/teams/{teamUuid}/byok-settings` | web / session | `patch_teams_teamuuid_byok_settings` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_invitations` | GET | `/api/teams/{teamUuid}/invitations` | web / session | `get_teams_teamuuid_invitations` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_invitations` | PATCH | `/api/teams/{teamUuid}/invitations` | web / session | `patch_teams_teamuuid_invitations` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_invitations` | POST | `/api/teams/{teamUuid}/invitations` | web / session | `post_teams_teamuuid_invitations` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_invite_link` | GET | `/api/teams/{teamUuid}/invite-link` | web / session | `get_teams_teamuuid_invite_link` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_invite_link` | POST | `/api/teams/{teamUuid}/invite-link` | web / session | `post_teams_teamuuid_invite_link` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_invite_link_email` | POST | `/api/teams/{teamUuid}/invite-link/email` | web / session | `post_teams_teamuuid_invite_link_email` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `delete_teams_teamUuid_join_requests` | DELETE | `/api/teams/{teamUuid}/join-requests` | web / session | `delete_teams_teamuuid_join_requests` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_join_requests` | GET | `/api/teams/{teamUuid}/join-requests` | web / session | `get_teams_teamuuid_join_requests` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_join_requests` | PATCH | `/api/teams/{teamUuid}/join-requests` | web / session | `patch_teams_teamuuid_join_requests` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_leave` | POST | `/api/teams/{teamUuid}/leave` | web / session | `post_teams_teamuuid_leave` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `delete_teams_teamUuid_members` | DELETE | `/api/teams/{teamUuid}/members` | web / session | `delete_teams_teamuuid_members` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_members` | GET | `/api/teams/{teamUuid}/members` | web / session | `get_teams_teamuuid_members` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_members` | PATCH | `/api/teams/{teamUuid}/members` | web / session | `patch_teams_teamuuid_members` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_members_self` | GET | `/api/teams/{teamUuid}/members/self` | web / session | `get_teams_teamuuid_members_self` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_members_self` | PATCH | `/api/teams/{teamUuid}/members/self` | web / session | `patch_teams_teamuuid_members_self` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_owner` | POST | `/api/teams/{teamUuid}/owner` | web / session | `post_teams_teamuuid_owner` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `delete_teams_teamUuid_provider_keys` | DELETE | `/api/teams/{teamUuid}/provider-keys` | web / session | `delete_teams_teamuuid_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_provider_keys` | GET | `/api/teams/{teamUuid}/provider-keys` | web / session | `get_teams_teamuuid_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_provider_keys` | PATCH | `/api/teams/{teamUuid}/provider-keys` | web / session | `patch_teams_teamuuid_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) |
| `post_teams_teamUuid_provider_keys` | POST | `/api/teams/{teamUuid}/provider-keys` | web / session | `post_teams_teamuuid_provider_keys` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_teams_teamUuid_provider_keys_validate` | POST | `/api/teams/{teamUuid}/provider-keys/validate` | web / session | `post_teams_teamuuid_provider_keys_validate` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_teams_teamUuid_settings` | PATCH | `/api/teams/{teamUuid}/settings` | web / session | `patch_teams_teamuuid_settings` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_teams_teamUuid_usage` | GET | `/api/teams/{teamUuid}/usage` | web / session | `get_teams_teamuuid_usage` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `patch_user_default_team` | PATCH | `/api/user/default-team` | web / session | `patch_user_default_team` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `get_user_responses_retention` | GET | `/api/user/responses-retention` | web / session | `get_user_responses_retention` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |
| `post_user_responses_retention` | POST | `/api/user/responses-retention` | web / session | `post_user_responses_retention` | [Reference](https://docs.nano-gpt.com/api-reference/teams) |

## tee (2)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `get_v1_tee_attestation` | GET | `/api/v1/tee/attestation` | api / apiKey | `get_v1_tee_attestation` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_tee_signature_requestId` | GET | `/api/v1/tee/signature/{requestId}` | api / apiKey | `get_v1_tee_signature_requestid` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## usage (5)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_check_balance` | POST | `/api/check-balance` | api / apiKey | `post_check_balance` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_subscription_v1_usage` | GET | `/api/subscription/v1/usage` | api / apiKey | `get_subscription_v1_usage` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_subscription_usage` | GET | `/api/v1/subscription/usage` | api / apiKey | `get_v1_subscription_usage` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/subscription-usage) |
| `get_v1_usage` | GET | `/api/v1/usage` | api / apiKey | `get_v1_usage` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_usage_requests_request_id` | GET | `/api/v1/usage/requests/{request_id}` | api / apiKey | `get_v1_usage_requests_request_id` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## video (6)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_generate_video` | POST | `/api/generate-video` | api / apiKey | `post_generate_video` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_generate_video_content` | GET | `/api/generate-video/content` | api / apiKey | `get_generate_video_content` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_generate_video_recover` | GET | `/api/generate-video/recover` | api / apiKey | `get_generate_video_recover` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_generate_video_status` | GET | `/api/generate-video/status` | api / apiKey | `get_generate_video_status` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `get_v1_video_models` | GET | `/api/v1/video-models` | api / none (optional API key) | `get_v1_video_models` | [Reference](https://docs.nano-gpt.com/api-reference/endpoint/video-models) |
| `get_video_status` | GET | `/api/video/status` | api / apiKey | `get_video_status` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## voice (4)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `post_voice_clone_minimax` | POST | `/api/voice-clone/minimax` | api / apiKey | `post_voice_clone_minimax` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_voice_clone_minimax_status` | POST | `/api/voice-clone/minimax/status` | api / apiKey | `post_voice_clone_minimax_status` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_voice_clone_qwen` | POST | `/api/voice-clone/qwen` | api / apiKey | `post_voice_clone_qwen` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |
| `post_voice_clone_qwen_status` | POST | `/api/voice-clone/qwen/status` | api / apiKey | `post_voice_clone_qwen_status` | [Reference](https://docs.nano-gpt.com/api-reference/openapi.json) |

## webhooks (6)

| Endpoint ID | Method | Path | Origin / auth | Named tool | Source |
| --- | --- | --- | --- | --- | --- |
| `delete_teams_teamUuid_webhook` | DELETE | `/api/teams/{teamUuid}/webhook` | web / session | `delete_teams_teamuuid_webhook` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |
| `get_teams_teamUuid_webhook` | GET | `/api/teams/{teamUuid}/webhook` | web / session | `get_teams_teamuuid_webhook` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |
| `post_teams_teamUuid_webhook` | POST | `/api/teams/{teamUuid}/webhook` | web / session | `post_teams_teamuuid_webhook` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |
| `put_teams_teamUuid_webhook` | PUT | `/api/teams/{teamUuid}/webhook` | web / session | `put_teams_teamuuid_webhook` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |
| `get_user_webhook_secret` | GET | `/api/user/webhook-secret` | web / session | `get_user_webhook_secret` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |
| `post_user_webhook_secret` | POST | `/api/user/webhook-secret` | web / session | `post_user_webhook_secret` | [Reference](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) |

