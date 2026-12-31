# PHP MIS REST API — integration guide

PARROT AI reads MIS data only through the MIS REST API, over HTTPS, from the Express backend. The browser never calls the MIS.

## Files to add to the MIS webroot

Add these two files to the MIS document root (for example `public_html/` on cPanel or `C:\xampp\htdocs\mis.visaconsultantcanada.com\` locally):

```
api/v1/index.php      # plain PHP router, uses the existing db.php mysqli connection
api/v1/.htaccess      # rewrites /api/v1/* to index.php
```

Reference copies are in `integrations/php-mis-api/reference-implementation/`.

Requirements: PHP 8.1+ with mysqli, existing `db.php` unchanged. The script creates two small tables on first call:

- `mis_api_tokens` — service tokens (stored hashed with sha256), scopes, active flag, optional expiry and last use.
- `mis_api_logs` — request_id, endpoint, method, status, token id, ip, duration.

Both tables are new; no existing table is altered.

## Create a service token

Generate a high-entropy token and store only its SHA-256 hash:

```sql
INSERT INTO mis_api_tokens (name, token_hash, scopes, active)
VALUES (
  'PARROT AI',
  SHA2('REPLACE_WITH_LONG_RANDOM_TOKEN', 256),
  'students:read,universities:read,programs:read,requirements:read,intakes:read,documents:read,scholarships:read',
  1
);
```

Or with PHP CLI from the MIS root:

```php
require __DIR__ . '/db.php';
$token = bin2hex(random_bytes(32));
$hash = hash('sha256', $token);
$stmt = $conn->prepare("INSERT INTO mis_api_tokens (name, token_hash, scopes, active) VALUES ('PARROT AI', ?, 'students:read,universities:read,programs:read,requirements:read,intakes:read,documents:read,scholarships:read', 1)");
$stmt->bind_param('s', $hash);
$stmt->execute();
echo $token . PHP_EOL;
```

Then set `MIS_API_BASE_URL` and `MIS_API_TOKEN` for the Express API.

## Endpoints

| Method | Path | Scope | Notes |
|---|---|---|---|
| GET | `/api/v1/health` | public | `{ ok, time, php, database }` equivalent JSON envelope |
| GET | `/api/v1/students` | students:read | `search`, `reference_number`, `assigned_counsellor`, `status`, `updated_since`, `page`, `limit` |
| GET | `/api/v1/students/:id` | students:read | numeric id or `user_id` |
| GET | `/api/v1/universities` | universities:read | `country` (ISO), `name`, `page`, `limit` |
| GET | `/api/v1/universities/:id` | universities:read | |
| GET | `/api/v1/universities/:id/programs` | programs:read | active programs |
| GET | `/api/v1/programs` | programs:read | `university_id`, `country`, `study_level`, `name`, `active`, `updated_since`, `page`, `limit` |
| GET | `/api/v1/programs/:id` | programs:read | |
| GET | `/api/v1/scholarships` | scholarships:read | maps `full_scholarships` |
| GET | `/api/v1/changes` | students+programs | `updated_since`, used by incremental sync |
| GET | `/api/v1/countries` | universities:read | |
| GET | `/api/v1/study-levels` | programs:read | |

Authentication: `Authorization: Bearer <token>` (also accepts `X-MIS-Token` for servers that strip Authorization). Responses follow `{ "success": true, "data": ..., "meta": ... }` or `{ "success": false, "error": { "code", "message", "request_id" } }`. Status codes: 200, 400, 401, 403, 404, 500, 503.

## Notes and limitations

- The MIS `countries.country_code` column is empty, so the API derives ISO codes from country names (`country_code_for()`). Add missing names there as new destinations appear.
- The MIS maintains no admission requirements, intakes, tuition, application fees or student documents API; those endpoints return empty/optional data until the MIS provides them. Requirements are managed in PARROT AI's verified enrichment layer.
- Deletions are not tracked by the MIS schema; a full synchronization replaces the cache transactionally.
- The live MIS must be updated with these files and a token before PARROT AI is pointed at `https://mis.visaconsultantcanada.com/api/v1`. This does not modify any existing table or page.

## Server-side safety

- Tokens are validated per request; revoked or expired tokens return 401.
- Scope checks return 403.
- Requests are logged in `mis_api_logs` with correlation-friendly `request_id`.
- No credentials or SQL errors are returned to the client.
