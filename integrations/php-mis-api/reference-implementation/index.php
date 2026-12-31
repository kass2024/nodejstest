<?php
/**
 * PARROT AI — MIS REST API v1 (reference implementation, plain PHP)
 * Reuses the existing MIS database connection (db.php) and MySQL schema.
 * Auth: Bearer service token stored hashed (sha256) in mis_api_tokens.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

require_once dirname(__DIR__, 2) . '/db.php';

const API_VERSION = 'v1';

function request_id(): string {
    static $id = null;
    if ($id === null) $id = bin2hex(random_bytes(8));
    return $id;
}

function respond(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ok($data, ?array $meta = null): void {
    $out = ['success' => true, 'data' => $data];
    if ($meta !== null) $out['meta'] = $meta;
    respond(200, $out);
}

function fail(int $status, string $code, string $message): void {
    respond($status, ['success' => false, 'error' => [
        'code' => $code, 'message' => $message, 'request_id' => request_id()
    ]]);
}

function ensure_tables(mysqli $conn): void {
    $conn->query("CREATE TABLE IF NOT EXISTS mis_api_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        scopes VARCHAR(500) NOT NULL,
        organization_id VARCHAR(100) DEFAULT 'default',
        active TINYINT(1) NOT NULL DEFAULT 1,
        expires_at DATETIME NULL,
        last_used_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query("CREATE TABLE IF NOT EXISTS mis_api_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        request_id VARCHAR(32) NOT NULL,
        endpoint VARCHAR(255) NOT NULL,
        method VARCHAR(10) NOT NULL,
        status_code INT NOT NULL,
        token_id INT NULL,
        ip VARCHAR(64) NULL,
        duration_ms INT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function auth(mysqli $conn, array $requiredScopes): array {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($header === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower($k) === 'authorization') { $header = $v; break; }
        }
    }
    if (stripos($header, 'Bearer ') === 0) {
        $token = trim(substr($header, 7));
    } else {
        $token = trim($_SERVER['HTTP_X_MIS_TOKEN'] ?? '');
    }
    if ($token === '') fail(401, 'UNAUTHENTICATED', 'A service token is required.');
    $hash = hash('sha256', $token);
    $stmt = $conn->prepare("SELECT id, name, scopes, organization_id, active, expires_at FROM mis_api_tokens WHERE token_hash = ? LIMIT 1");
    $stmt->bind_param('s', $hash);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    if (!$row) fail(401, 'UNAUTHENTICATED', 'Invalid service token.');
    if (!(int)$row['active']) fail(401, 'UNAUTHENTICATED', 'Service token is revoked.');
    if ($row['expires_at'] !== null && strtotime($row['expires_at']) < time()) fail(401, 'UNAUTHENTICATED', 'Service token has expired.');
    $scopes = array_map('trim', explode(',', (string)$row['scopes']));
    foreach ($requiredScopes as $s) {
        if (!in_array($s, $scopes, true) && !in_array('*', $scopes, true)) {
            fail(403, 'FORBIDDEN', 'Token is missing scope: ' . $s);
        }
    }
    $upd = $conn->prepare("UPDATE mis_api_tokens SET last_used_at = NOW() WHERE id = ?");
    $upd->bind_param('i', $row['id']); $upd->execute();
    return $row;
}

function log_request(mysqli $conn, int $status, ?int $tokenId, int $started): void {
    $endpoint = substr($_SERVER['REQUEST_URI'] ?? '', 0, 255);
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $ip = $_SERVER['REMOTE_ADDR'] ?? null;
    $ms = (int)((microtime(true) - $started) * 1000);
    $rid = request_id();
    $stmt = $conn->prepare("INSERT INTO mis_api_logs (request_id, endpoint, method, status_code, token_id, ip, duration_ms) VALUES (?,?,?,?,?,?,?)");
    $stmt->bind_param('sssiisi', $rid, $endpoint, $method, $status, $tokenId, $ip, $ms);
    $stmt->execute();
}

function paginate(array $query, int $defaultLimit = 50, int $maxLimit = 200): array {
    $page = max(1, (int)($query['page'] ?? 1));
    $limit = min($maxLimit, max(1, (int)($query['limit'] ?? $defaultLimit)));
    return [$page, $limit, ($page - 1) * $limit];
}

function meta(array $query, int $page, int $limit, int $total): array {
    $next = ($page * $limit) < $total ? $page + 1 : null;
    return ['page' => $page, 'limit' => $limit, 'total' => $total, 'next_cursor' => $next !== null ? (string)$next : null];
}

function country_code_for(?string $name, ?string $code): ?string {
    if ($code !== null && trim($code) !== '') return strtoupper(trim($code));
    if ($name === null) return null;
    static $map = [
        'canada'=>'CA','united states'=>'US','usa'=>'US','united kingdom'=>'GB','uk'=>'GB','ireland'=>'IE',
        'germany'=>'DE','france'=>'FR','belgium'=>'BE','netherlands'=>'NL','finland'=>'FI','sweden'=>'SE',
        'australia'=>'AU','new zealand'=>'NZ','china'=>'CN','india'=>'IN','kenya'=>'KE','rwanda'=>'RW',
        'uganda'=>'UG','tanzania'=>'TZ','burundi'=>'BI','ethiopia'=>'ET','democratic republic of congo'=>'CD',
        'dr congo'=>'CD','nigeria'=>'NG','ghana'=>'GH','south africa'=>'ZA','pakistan'=>'PK','bangladesh'=>'BD',
        'hungary'=>'HU','malta'=>'MT','cyprus'=>'CY','turkey'=>'TR','poland'=>'PL','portugal'=>'PT',
        'czech republic'=>'CZ','czechia'=>'CZ','qatar'=>'QA','dubai'=>'AE','united arab emirates'=>'AE',
        'russia'=>'RU','uzbekistan'=>'UZ','georgia'=>'GE','serbia'=>'RS','netherlands'=>'NL','switzerland'=>'CH',
        'austria'=>'AT','italy'=>'IT','spain'=>'ES','denmark'=>'DK','norway'=>'NO','japan'=>'JP',
        'south korea'=>'KR','korea'=>'KR','singapore'=>'SG','malaysia'=>'MY','brazil'=>'BR','mexico'=>'MX',
    ];
    $k = strtolower(trim($name));
    return $map[$k] ?? null;
}
function map_student(array $r): array {
    $full = trim(implode(' ', array_filter([$r['first_name'] ?? null, $r['middle_name'] ?? null, $r['last_name'] ?? null], fn($v) => $v !== null && $v !== '')));
    return [
        'id' => (string)$r['id'],
        'reference_number' => (string)($r['user_id'] ?? ''),
        'first_name' => $r['first_name'] ?? null,
        'middle_name' => $r['middle_name'] ?? null,
        'last_name' => $r['last_name'] ?? null,
        'full_name' => $full,
        'email' => $r['email'] ?? null,
        'phone' => trim(($r['area_code'] ?? '') . ' ' . ($r['phone_number'] ?? '')) ?: null,
        'nationality' => $r['nationality'] ?? null,
        'country_of_residence' => $r['country_of_birth'] ?? null,
        'city' => $r['city'] ?? null,
        'preferred_study_level' => $r['intended_study_level'] ?? null,
        'preferred_field_of_study' => null,
        'preferred_destinations' => $r['destination'] !== null && $r['destination'] !== '' ? array_values(array_filter(array_map('trim', explode(',', (string)$r['destination'])))) : [],
        'preferred_intake' => $r['academic_session'] ?? null,
        'tuition_budget' => null,
        'budget_currency' => null,
        'assigned_counsellor_id' => $r['assigned_to_admin_id'] !== null ? (string)$r['assigned_to_admin_id'] : null,
        'status' => ((int)($r['submitted'] ?? 0) === 1) ? 'submitted' : 'active',
        'application_id' => $r['application_id'] ?? null,
        'created_at' => isset($r['created_at']) ? date('c', strtotime($r['created_at'])) : null,
        'updated_at' => isset($r['updated_at']) ? date('c', strtotime($r['updated_at'])) : null,
    ];
}

function map_university(array $r): array {
    return [
        'id' => (string)$r['id'],
        'name' => $r['name'],
        'country_code' => country_code_for($r['country_name'] ?? null, $r['country_code'] ?? null),
        'country' => $r['country_name'] ?? null,
        'city' => null,
        'website' => null,
        'institution_type' => null,
        'partnership_status' => null,
        'active' => true,
        'region_id' => $r['region_id'] !== null ? (string)$r['region_id'] : null,
        'updated_at' => null,
    ];
}

function map_program(array $r): array {
    return [
        'id' => (string)$r['id'],
        'university_id' => (string)$r['university_id'],
        'university_name' => $r['university_name'] ?? null,
        'name' => $r['program_name'],
        'study_level' => $r['level_name'] ?? null,
        'field_of_study' => null,
        'duration_months' => null,
        'country_code' => country_code_for($r['country_name'] ?? null, $r['country_code'] ?? null),
        'country' => $r['country_name'] ?? null,
        'tuition_fee' => null,
        'tuition_currency' => null,
        'tuition_fee_period' => null,
        'application_fee' => null,
        'official_url' => null,
        'status' => ((int)$r['is_active'] === 1) ? 'active' : 'inactive',
        'updated_at' => isset($r['created_at']) ? date('c', strtotime($r['created_at'])) : null,
    ];
}

function route_parts(): array {
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $pos = strpos($uri, '/api/' . API_VERSION);
    if ($pos !== false) $uri = substr($uri, $pos + strlen('/api/' . API_VERSION));
    $uri = trim($uri, '/');
    return $uri === '' ? [] : explode('/', $uri);
}

$started = microtime(true);
$conn = $conn ?? null;
if (!$conn instanceof mysqli) fail(503, 'MIS_UNAVAILABLE', 'Database connection unavailable.');
ensure_tables($conn);

$parts = route_parts();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$token = null;

// Health is public
if ($parts === ['health']) {
    ok(['status' => 'ok', 'time' => gmdate('c'), 'version' => API_VERSION]);
}

try {
    if (count($parts) === 0) fail(404, 'RESOURCE_NOT_FOUND', 'Endpoint not found.');

    $resource = $parts[0];
    $id = $parts[1] ?? null;

    if ($resource === 'students') {
        $token = auth($conn, ['students:read']);
        if ($id !== null) {
            $stmt = $conn->prepare("SELECT * FROM student_applications WHERE id = ? OR user_id = ? LIMIT 1");
            $stmt->bind_param('ss', $id, $id);
            $stmt->execute();
            $row = $stmt->get_result()->fetch_assoc();
            if (!$row) fail(404, 'RESOURCE_NOT_FOUND', 'Student not found.');
            ok(map_student($row));
        }
        [$page, $limit, $offset] = paginate($_GET);
        $where = []; $types = ''; $params = [];
        if (!empty($_GET['search'])) {
            $like = '%' . $_GET['search'] . '%';
            $where[] = "(first_name LIKE ? OR last_name LIKE ? OR middle_name LIKE ? OR email LIKE ? OR user_id LIKE ? OR application_id LIKE ?)";
            $types .= 'ssssss'; array_push($params, $like, $like, $like, $like, $like, $like);
        }
        if (!empty($_GET['reference_number'])) { $where[] = "user_id = ?"; $types .= 's'; $params[] = $_GET['reference_number']; }
        if (!empty($_GET['assigned_counsellor'])) { $where[] = "assigned_to_admin_id = ?"; $types .= 's'; $params[] = $_GET['assigned_counsellor']; }
        if (!empty($_GET['status'])) { $where[] = "((? = 'submitted' AND submitted = 1) OR (? = 'active' AND (submitted IS NULL OR submitted = 0)))"; $types .= 'ss'; array_push($params, $_GET['status'], $_GET['status']); }
        if (!empty($_GET['updated_since'])) { $where[] = "updated_at >= ?"; $types .= 's'; $params[] = $_GET['updated_since']; }
        $wsql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $count = $conn->prepare("SELECT COUNT(*) AS c FROM student_applications $wsql");
        if ($types !== '') $count->bind_param($types, ...$params);
        $count->execute();
        $total = (int)$count->get_result()->fetch_assoc()['c'];
        $sql = "SELECT * FROM student_applications $wsql ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?";
        $stmt = $conn->prepare($sql);
        $t2 = $types . 'ii'; $p2 = array_merge($params, [$limit, $offset]);
        $stmt->bind_param($t2, ...$p2);
        $stmt->execute();
        $rows = []; $res = $stmt->get_result();
        while ($r = $res->fetch_assoc()) $rows[] = map_student($r);
        ok($rows, meta($_GET, $page, $limit, $total));
    }

    if ($resource === 'universities') {
        $token = auth($conn, ['universities:read']);
        if ($id !== null) {
            $stmt = $conn->prepare("SELECT u.*, c.name AS country_name, c.country_code FROM universities u LEFT JOIN countries c ON c.id = u.country_id WHERE u.id = ? LIMIT 1");
            $stmt->bind_param('s', $id); $stmt->execute();
            $row = $stmt->get_result()->fetch_assoc();
            if (!$row) fail(404, 'RESOURCE_NOT_FOUND', 'University not found.');
            if (isset($parts[2]) && $parts[2] === 'programs') {
                $stmt2 = $conn->prepare("SELECT p.*, pl.name AS level_name, c.name AS country_name, c.country_code, u.name AS university_name FROM programs p JOIN universities u ON u.id = p.university_id LEFT JOIN program_levels pl ON pl.id = p.program_level_id LEFT JOIN countries c ON c.id = u.country_id WHERE p.university_id = ? AND p.is_active = 1 ORDER BY p.program_name");
                $stmt2->bind_param('s', $id); $stmt2->execute();
                $res = $stmt2->get_result(); $rows = [];
                while ($r = $res->fetch_assoc()) $rows[] = map_program($r);
                ok($rows);
            }
            ok(map_university($row));
        }
        [$page, $limit, $offset] = paginate($_GET);
        $where = []; $types = ''; $params = [];
        if (!empty($_GET['country'])) { $where[] = "c.country_code = ?"; $types .= 's'; $params[] = $_GET['country']; }
        if (!empty($_GET['name'])) { $where[] = "u.name LIKE ?"; $types .= 's'; $params[] = '%' . $_GET['name'] . '%'; }
        $wsql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $count = $conn->prepare("SELECT COUNT(*) AS c FROM universities u LEFT JOIN countries c ON c.id = u.country_id $wsql");
        if ($types !== '') $count->bind_param($types, ...$params);
        $count->execute(); $total = (int)$count->get_result()->fetch_assoc()['c'];
        $stmt = $conn->prepare("SELECT u.*, c.name AS country_name, c.country_code FROM universities u LEFT JOIN countries c ON c.id = u.country_id $wsql ORDER BY u.name LIMIT ? OFFSET ?");
        $t2 = $types . 'ii'; $p2 = array_merge($params, [$limit, $offset]);
        $stmt->bind_param($t2, ...$p2); $stmt->execute();
        $rows = []; $res = $stmt->get_result();
        while ($r = $res->fetch_assoc()) $rows[] = map_university($r);
        ok($rows, meta($_GET, $page, $limit, $total));
    }

    if ($resource === 'programs') {
        $token = auth($conn, ['programs:read']);
        if ($id !== null) {
            $stmt = $conn->prepare("SELECT p.*, pl.name AS level_name, c.name AS country_name, c.country_code, u.name AS university_name FROM programs p JOIN universities u ON u.id = p.university_id LEFT JOIN program_levels pl ON pl.id = p.program_level_id LEFT JOIN countries c ON c.id = u.country_id WHERE p.id = ? LIMIT 1");
            $stmt->bind_param('s', $id); $stmt->execute();
            $row = $stmt->get_result()->fetch_assoc();
            if (!$row) fail(404, 'RESOURCE_NOT_FOUND', 'Program not found.');
            ok(map_program($row));
        }
        [$page, $limit, $offset] = paginate($_GET, 50, 500);
        $where = []; $types = ''; $params = [];
        if (!empty($_GET['university_id'])) { $where[] = "p.university_id = ?"; $types .= 's'; $params[] = $_GET['university_id']; }
        if (!empty($_GET['country'])) { $where[] = "c.country_code = ?"; $types .= 's'; $params[] = $_GET['country']; }
        if (!empty($_GET['study_level'])) { $where[] = "pl.name = ?"; $types .= 's'; $params[] = $_GET['study_level']; }
        if (!empty($_GET['name'])) { $where[] = "p.program_name LIKE ?"; $types .= 's'; $params[] = '%' . $_GET['name'] . '%'; }
        if (isset($_GET['active']) && $_GET['active'] !== '') { $where[] = "p.is_active = ?"; $types .= 'i'; $params[] = (int)$_GET['active']; }
        if (!empty($_GET['updated_since'])) { $where[] = "p.created_at >= ?"; $types .= 's'; $params[] = $_GET['updated_since']; }
        $wsql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $base = "FROM programs p JOIN universities u ON u.id = p.university_id LEFT JOIN program_levels pl ON pl.id = p.program_level_id LEFT JOIN countries c ON c.id = u.country_id $wsql";
        $count = $conn->prepare("SELECT COUNT(*) AS c $base");
        if ($types !== '') $count->bind_param($types, ...$params);
        $count->execute(); $total = (int)$count->get_result()->fetch_assoc()['c'];
        $stmt = $conn->prepare("SELECT p.*, pl.name AS level_name, c.name AS country_name, c.country_code, u.name AS university_name $base ORDER BY p.id LIMIT ? OFFSET ?");
        $t2 = $types . 'ii'; $p2 = array_merge($params, [$limit, $offset]);
        $stmt->bind_param($t2, ...$p2); $stmt->execute();
        $rows = []; $res = $stmt->get_result();
        while ($r = $res->fetch_assoc()) $rows[] = map_program($r);
        ok($rows, meta($_GET, $page, $limit, $total));
    }

    if ($resource === 'scholarships') {
        $token = auth($conn, ['scholarships:read']);
        $stmt = $conn->query("SELECT * FROM full_scholarships ORDER BY id");
        $rows = [];
        while ($r = $stmt->fetch_assoc()) {
            $rows[] = [
                'id' => (string)$r['id'],
                'name' => $r['serial_no'] . ' — ' . $r['school_name'],
                'funder' => $r['school_name'],
                'country' => $r['country'],
                'study_level' => $r['study_level'],
                'supervisor_required' => $r['supervisor_required'],
                'english_requirement' => $r['english_requirement'],
                'official_url' => $r['application_link'] ?: $r['university_link'],
                'university_link' => $r['university_link'],
                'updated_at' => isset($r['created_at']) ? date('c', strtotime($r['created_at'])) : null,
            ];
        }
        ok($rows);
    }

    if ($resource === 'changes') {
        $token = auth($conn, ['students:read', 'universities:read', 'programs:read']);
        $since = $_GET['updated_since'] ?? null;
        $students = []; $programs = [];
        if ($since) {
            $stmt = $conn->prepare("SELECT * FROM student_applications WHERE updated_at >= ? ORDER BY updated_at");
            $stmt->bind_param('s', $since); $stmt->execute();
            $res = $stmt->get_result();
            while ($r = $res->fetch_assoc()) $students[] = map_student($r);
            $stmt2 = $conn->prepare("SELECT p.*, pl.name AS level_name, c.name AS country_name, c.country_code, u.name AS university_name FROM programs p JOIN universities u ON u.id = p.university_id LEFT JOIN program_levels pl ON pl.id = p.program_level_id LEFT JOIN countries c ON c.id = u.country_id WHERE p.created_at >= ? ORDER BY p.created_at");
            $stmt2->bind_param('s', $since); $stmt2->execute();
            $res2 = $stmt2->get_result();
            while ($r = $res2->fetch_assoc()) $programs[] = map_program($r);
        }
        ok(['students' => $students, 'programs' => $programs, 'cursor' => gmdate('c')]);
    }

    if ($resource === 'countries') {
        $token = auth($conn, ['universities:read']);
        $res = $conn->query("SELECT id, name, country_code FROM countries ORDER BY name");
        $rows = []; while ($r = $res->fetch_assoc()) $rows[] = $r;
        ok($rows);
    }

    if ($resource === 'study-levels') {
        $token = auth($conn, ['programs:read']);
        $res = $conn->query("SELECT id, name, abbreviation FROM program_levels ORDER BY id");
        $rows = []; while ($r = $res->fetch_assoc()) $rows[] = $r;
        ok($rows);
    }

    fail(404, 'RESOURCE_NOT_FOUND', 'Endpoint not found.');
} catch (Throwable $e) {
    error_log('[parrot-mis-api] ' . $e->getMessage());
    fail(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}
