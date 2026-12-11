import { ZipArchive } from 'archiver';
import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { PassThrough } from 'stream';

export type ExportFormat = 'theme' | 'plugin' | 'static' | 'complete';

interface ExportOptions {
  rootDir: string;
  res: Response;
  initialStateJson: string;
  format?: ExportFormat;
}

let inFlightBuild: Promise<string> | null = null;

function getMaxMtimeMs(targetPath: string): number {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let max = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.data' || entry.name === '.git' || entry.name === 'dist') {
      continue;
    }
    const childMax = getMaxMtimeMs(path.join(targetPath, entry.name));
    if (childMax > max) max = childMax;
  }
  return max;
}

async function ensureFreshWpBundle(rootDir: string): Promise<string> {
  const wpDistDir = path.resolve(rootDir, '.data', 'wp-dist');
  const wpDistIndex = path.join(wpDistDir, 'index.html');

  const srcMtime = Math.max(
    getMaxMtimeMs(path.join(rootDir, 'src')),
    getMaxMtimeMs(path.join(rootDir, 'public')),
    getMaxMtimeMs(path.join(rootDir, 'index.html')),
    getMaxMtimeMs(path.join(rootDir, 'vite.config.ts')),
    getMaxMtimeMs(path.join(rootDir, 'package.json'))
  );

  const distMtime = fs.existsSync(wpDistIndex) ? fs.statSync(wpDistIndex).mtimeMs : 0;
  if (distMtime > 0 && distMtime >= srcMtime) {
    return wpDistDir;
  }

  if (inFlightBuild) {
    return inFlightBuild;
  }

  inFlightBuild = (async () => {
    const { build } = await import('vite');
    await build({
      configFile: path.resolve(rootDir, 'vite.config.ts'),
      root: rootDir,
      base: './',
      logLevel: 'silent',
      build: {
        outDir: wpDistDir,
        emptyOutDir: true,
      },
    });
    return wpDistDir;
  })();

  try {
    return await inFlightBuild;
  } finally {
    inFlightBuild = null;
  }
}

interface ParsedBundleTags {
  stylesHtml: string;
  scriptsHtml: string;
  preloadHtml: string;
  rawHtml: string;
}

function parseBuiltIndexTags(wpDistDir: string, phpUrlExpr: string): ParsedBundleTags {
  const indexPath = path.join(wpDistDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error('Built bundle index.html was not generated.');
  }
  const html = fs.readFileSync(indexPath, 'utf-8');

  const cssMatches = html.match(/<link[^>]+rel="stylesheet"[^>]*>/g) || [];
  const preloadMatches = html.match(/<link[^>]+rel="modulepreload"[^>]*>/g) || [];
  const jsMatches = html.match(/<script[^>]+type="module"[^>]*><\/script>/g) || [];

  const rewriteHref = (tag: string) =>
    tag.replace(/href="(?:\.\/|\/)?assets\//g, `href="<?php echo esc_url(${phpUrlExpr} . 'assets/'); ?>`);
  const rewriteSrc = (tag: string) =>
    tag.replace(/src="(?:\.\/|\/)?assets\//g, `src="<?php echo esc_url(${phpUrlExpr} . 'assets/'); ?>`);

  return {
    stylesHtml: cssMatches.map(rewriteHref).join('\n  '),
    preloadHtml: preloadMatches.map(rewriteHref).join('\n  '),
    scriptsHtml: jsMatches.map(rewriteSrc).join('\n  '),
    rawHtml: html,
  };
}

function buildSharedRestApiPhp(): string {
  return `<?php
/**
 * Fabrika Blast Full-Stack WordPress REST API Bridge
 * Mirrors all platform services: Auth, CMS/Pricing, Bookings, Payments, Gemini AI, Customer Simulator, Social/WhatsApp, and 3D Metrology Inspections.
 */

if (!defined('ABSPATH')) {
    exit;
}

function fabrika_blast_install_db_and_seed($seed_file_path = '') {
    global $wpdb;
    $charset_collate = $wpdb->get_charset_collate();

    $bookings_table = $wpdb->prefix . 'fabrika_bookings';
    $inspections_table = $wpdb->prefix . 'fabrika_inspections';

    $sql_bookings = "CREATE TABLE IF NOT EXISTS $bookings_table (
        id varchar(80) NOT NULL,
        reference_code varchar(40) NOT NULL,
        payload longtext NOT NULL,
        created_at datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id)
    ) $charset_collate;";

    $sql_inspections = "CREATE TABLE IF NOT EXISTS $inspections_table (
        id varchar(80) NOT NULL,
        payload longtext NOT NULL,
        updated_at datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id)
    ) $charset_collate;";

    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    dbDelta($sql_bookings);
    dbDelta($sql_inspections);

    $existing = get_option('fabrika_blast_state', '');
    if (empty($existing) && !empty($seed_file_path) && file_exists($seed_file_path)) {
        $seed_contents = file_get_contents($seed_file_path);
        if ($seed_contents !== false && strlen($seed_contents) > 2) {
            update_option('fabrika_blast_state', $seed_contents, false);
        }
    }
    update_option('fabrika_blast_db_version', '2.1.0', false);
}

function fabrika_blast_ensure_ready($seed_file_path = '') {
    if (get_option('fabrika_blast_db_version') !== '2.1.0' || empty(get_option('fabrika_blast_state', ''))) {
        fabrika_blast_install_db_and_seed($seed_file_path);
    }
}

function fabrika_extract_bearer_token($request) {
    $auth = $request->get_header('authorization');
    if (empty($auth) && !empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $auth = $_SERVER['HTTP_AUTHORIZATION'];
    }
    if (empty($auth) && !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $auth = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (empty($auth) && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (!empty($headers['Authorization'])) {
            $auth = $headers['Authorization'];
        } elseif (!empty($headers['authorization'])) {
            $auth = $headers['authorization'];
        }
    }
    if ($auth && stripos($auth, 'Bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    return '';
}

function fabrika_verify_admin_token($request) {
    $token = fabrika_extract_bearer_token($request);
    if (empty($token) || !preg_match('/^[a-zA-Z0-9]+$/', $token)) {
        return false;
    }
    return (bool) get_transient('fabrika_session_' . $token);
}

function fabrika_json_error($message, $status = 400) {
    return new WP_REST_Response(['error' => $message], $status);
}

function fabrika_sanitize_id($raw) {
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) $raw);
    return substr($clean, 0, 80);
}

function fabrika_get_scans_base_dir() {
    $upload = wp_upload_dir();
    $base = trailingslashit($upload['basedir']) . 'fabrika-blast-scans';
    if (!file_exists($base)) {
        wp_mkdir_p($base);
    }
    return $base;
}

function fabrika_validate_safe_webhook($url) {
    $url = esc_url_raw((string) $url);
    if (empty($url) || stripos($url, 'https://') !== 0) {
        return false;
    }
    if (function_exists('wp_http_validate_url') && !wp_http_validate_url($url)) {
        return false;
    }
    $parts = wp_parse_url($url);
    $host = strtolower((string) ($parts['host'] ?? ''));
    if (empty($host) || $host === 'localhost' || $host === '0.0.0.0' || substr($host, -6) === '.local') {
        return false;
    }
    $ip = gethostbyname($host);
    if (filter_var($ip, FILTER_VALIDATE_IP)) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return false;
        }
    }
    return $url;
}

function fabrika_call_gemini_rest($model, $contents, $generation_config = [], $system_instruction = '') {
    $api_key = trim((string) get_option('fabrika_blast_gemini_key', ''));
    if (empty($api_key)) {
        return ['error' => 'مفتاح Gemini API غير مضاف في إعدادات ووردبريس (Fabrika Blast -> الإعدادات).', 'status' => 503];
    }

    $endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent';
    $payload = ['contents' => $contents];
    if (!empty($generation_config)) {
        $payload['generationConfig'] = $generation_config;
    }
    if (!empty($system_instruction)) {
        $payload['systemInstruction'] = [
            'parts' => [['text' => $system_instruction]],
        ];
    }

    $resp = wp_remote_post($endpoint, [
        'timeout' => 90,
        'headers' => [
            'Content-Type' => 'application/json',
            'x-goog-api-key' => $api_key,
        ],
        'body' => wp_json_encode($payload),
    ]);

    if (is_wp_error($resp)) {
        return ['error' => $resp->get_error_message(), 'status' => 502];
    }

    $code = wp_remote_retrieve_response_code($resp);
    $data = json_decode(wp_remote_retrieve_body($resp), true);
    if ($code < 200 || $code >= 300) {
        $msg = $data['error']['message'] ?? ('Gemini HTTP ' . $code);
        return ['error' => $msg, 'status' => $code];
    }
    return ['data' => $data, 'status' => 200];
}

function fabrika_extract_gemini_text($data) {
    $parts = $data['candidates'][0]['content']['parts'] ?? [];
    $out = '';
    foreach ($parts as $p) {
        if (!empty($p['text'])) {
            $out .= $p['text'];
        }
    }
    return trim($out);
}

function fabrika_extract_gemini_image_data_url($data) {
    $parts = $data['candidates'][0]['content']['parts'] ?? [];
    foreach ($parts as $p) {
        if (!empty($p['inlineData']['data'])) {
            $mime = !empty($p['inlineData']['mimeType']) ? $p['inlineData']['mimeType'] : 'image/png';
            return 'data:' . $mime . ';base64,' . $p['inlineData']['data'];
        }
    }
    return '';
}

add_action('rest_api_init', function () {
    register_rest_route('fabrika-blast/v1', '/health', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function () {
            $gemini_key = trim((string) get_option('fabrika_blast_gemini_key', ''));
            $paymob_key = trim((string) get_option('fabrika_blast_paymob_key', ''));
            $fawry_key = trim((string) get_option('fabrika_blast_fawry_key', ''));
            $pw_hash = get_option('fabrika_blast_admin_hash', '');
            return [
                'status' => 'ok',
                'service' => 'fabrika-blast-wordpress',
                'wordpress' => true,
                'geminiConfigured' => !empty($gemini_key),
                'paidMediaAiEnabled' => !empty($gemini_key),
                'firebaseConfigured' => false,
                'paymobServerConfigured' => !empty($paymob_key),
                'fawryServerConfigured' => !empty($fawry_key),
                'passwordAuthConfigured' => !empty($pw_hash),
                'timestamp' => gmdate('c'),
            ];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/public/state', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function () {
            $raw = get_option('fabrika_blast_state', '{}');
            $state = json_decode($raw, true);
            if (!is_array($state)) $state = [];
            return [
                'seeded' => !empty($state['seeded']),
                'siteConfig' => $state['siteConfig'] ?? null,
                'services' => $state['services'] ?? null,
                'gallery' => $state['gallery'] ?? null,
                'beforeAfterPairs' => $state['beforeAfterPairs'] ?? null,
            ];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/public/bookings', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_bookings';
            $body = $request->get_json_params();
            if (!is_array($body)) return fabrika_json_error('Invalid booking payload.', 400);

            $customer_name = sanitize_text_field(substr((string) ($body['customerName'] ?? ''), 0, 100));
            $phone = sanitize_text_field(substr((string) ($body['phone'] ?? ''), 0, 24));
            $vehicle = sanitize_text_field(substr((string) ($body['vehicleModel'] ?? ''), 0, 120));
            if (strlen($customer_name) < 2 || strlen($phone) < 8 || strlen($vehicle) < 2) {
                return fabrika_json_error('بيانات الحجز الأساسية غير مكتملة.', 400);
            }

            $id = fabrika_sanitize_id($body['id'] ?? ('bk-' . time() . '-' . wp_rand(100, 999)));
            $ref = sanitize_text_field(substr((string) ($body['referenceCode'] ?? ('FB-' . wp_rand(1000, 9999))), 0, 30));

            $record = [
                'id' => $id,
                'referenceCode' => $ref,
                'customerName' => $customer_name,
                'phone' => $phone,
                'clientType' => (($body['clientType'] ?? '') === 'B2B') ? 'B2B' : 'B2C',
                'vehicleModel' => $vehicle,
                'area' => sanitize_text_field(substr((string) ($body['area'] ?? ''), 0, 100)),
                'serviceId' => sanitize_text_field(substr((string) ($body['serviceId'] ?? ''), 0, 100)),
                'serviceTitle' => sanitize_text_field(substr((string) ($body['serviceTitle'] ?? ''), 0, 120)),
                'preferredWindow' => sanitize_text_field(substr((string) ($body['preferredWindow'] ?? ''), 0, 80)),
                'notes' => sanitize_textarea_field(substr((string) ($body['notes'] ?? ''), 0, 500)),
                'status' => 'waitlist',
                'paymentMethod' => sanitize_text_field((string) ($body['paymentMethod'] ?? 'cash_on_site')),
                'paymentStatus' => (($body['paymentMethod'] ?? 'cash_on_site') === 'cash_on_site') ? 'unpaid' : 'pending_verification',
                'paymentReference' => sanitize_text_field(substr((string) ($body['paymentReference'] ?? ''), 0, 120)),
                'depositAmountEgp' => max(0, min(50000, (float) ($body['depositAmountEgp'] ?? 0))),
                'quotedPriceEgp' => max(0, min(500000, (float) ($body['quotedPriceEgp'] ?? 0))),
                'loyaltyStampCount' => (int) ($body['loyaltyStampCount'] ?? 0),
                'createdAt' => gmdate('c'),
                'updatedAt' => gmdate('c'),
            ];

            $wpdb->replace($table, [
                'id' => $id,
                'reference_code' => $ref,
                'payload' => wp_json_encode($record),
                'created_at' => current_time('mysql'),
            ]);

            return ['ok' => true, 'id' => $id, 'booking' => $record];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/payments/create-checkout', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            if (!is_array($body)) return fabrika_json_error('Invalid payment payload.', 400);

            $method = sanitize_text_field((string) ($body['paymentMethod'] ?? 'cash_on_site'));
            $amount = max(0, (float) ($body['depositAmountEgp'] ?? 1000));
            $ref = sanitize_text_field((string) ($body['referenceCode'] ?? ('FB-' . time())));

            if ($method === 'instapay') {
                $handle = sanitize_text_field((string) ($body['instapayHandle'] ?? 'fabrikablast@instapay'));
                return [
                    'gateway' => 'instapay',
                    'status' => 'awaiting_transfer',
                    'paymentReference' => 'IP-' . $ref,
                    'instructionsAr' => "حوّل مبلغ {$amount} ج.م إلى حساب InstaPay: {$handle} واكتب كود الحجز ({$ref}) في الملاحظات.",
                    'instructionsEn' => "Transfer {$amount} EGP to InstaPay handle {$handle} and include booking code {$ref}.",
                ];
            }
            if ($method === 'vodafone_cash') {
                $wallet = sanitize_text_field((string) ($body['vodafoneCashNumber'] ?? '01025039382'));
                return [
                    'gateway' => 'vodafone_cash',
                    'status' => 'awaiting_transfer',
                    'paymentReference' => 'VF-' . $ref,
                    'instructionsAr' => "حوّل عربون {$amount} ج.م عبر فودافون كاش إلى {$wallet} وارفق إيصال التحويل على الواتساب بكود {$ref}.",
                    'instructionsEn' => "Send {$amount} EGP via Vodafone Cash to {$wallet} and share receipt with code {$ref}.",
                ];
            }
            if ($method === 'fawry') {
                $merchant = sanitize_text_field((string) ($body['fawryMerchantCode'] ?? '78842'));
                $fawry_ref = $merchant . substr(preg_replace('/[^0-9]/', '', (string) time()), -6);
                return [
                    'gateway' => 'fawry',
                    'status' => 'pending_fawry_code',
                    'paymentReference' => $fawry_ref,
                    'instructionsAr' => "ادفع {$amount} ج.م في أي ماكينة فوري على كود التاجر {$merchant} برقم مرجعي: {$fawry_ref}.",
                    'instructionsEn' => "Pay {$amount} EGP at any Fawry outlet using Merchant {$merchant} and reference {$fawry_ref}.",
                ];
            }
            if ($method === 'card') {
                $iframe_url = esc_url_raw((string) ($body['paymobIframeUrl'] ?? ''));
                return [
                    'gateway' => 'paymob',
                    'status' => !empty($iframe_url) ? 'redirect_ready' : 'configured_manual',
                    'paymentReference' => 'PM-' . $ref,
                    'checkoutUrl' => !empty($iframe_url) ? $iframe_url : null,
                    'instructionsAr' => !empty($iframe_url)
                        ? 'تم تجهيز رابط الدفع الآمن بالبطاقة البنكية عبر Paymob.'
                        : 'أضف رابط Paymob Iframe أو مفاتيح Paymob في إعدادات المنصة لتفعيل الدفع الفوري بالبطاقة.',
                    'instructionsEn' => !empty($iframe_url)
                        ? 'Paymob card checkout URL ready.'
                        : 'Configure Paymob Iframe URL or server API key to activate instant card checkout.',
                ];
            }

            return [
                'gateway' => 'cash_on_site',
                'status' => 'reserved',
                'paymentReference' => 'CASH-' . $ref,
                'instructionsAr' => "تم تسجيل حجزك المبدئي بنظام الدفع عند المعاينة والتنفيذ في الموقع (كود {$ref}).",
                'instructionsEn' => "Booking registered for cash on site (Code {$ref}).",
            ];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/public/simulate-after', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            if (!is_array($body) || empty($body['imageBase64'])) {
                return fabrika_json_error('يرجى رفع صورة أو التقاط لقطة من الفيديو أولاً.', 400);
            }

            $raw_b64 = (string) $body['imageBase64'];
            $clean_b64 = preg_replace('/^data:[^;]+;base64,/', '', $raw_b64);
            $mime = sanitize_text_field((string) ($body['mimeType'] ?? 'image/jpeg'));
            $subject = (($body['subjectType'] ?? '') === 'single_part') ? 'single_part' : 'full_car';
            $mode = sanitize_text_field((string) ($body['targetMode'] ?? 'bare_metal'));
            $color = sanitize_text_field((string) ($body['paintColor'] ?? 'Obsidian Metallic Black'));
            $part_desc = sanitize_text_field((string) ($body['partDescription'] ?? ''));

            $finish_prompt = 'Strip every layer of old paint, primer, rust, oxidation, and body filler off the surface so it looks freshly wet-blasted with soda and fine glass to clean, smooth, bright bare factory steel (85 micron original sheet metal) with subtle dry metallic grain and zero sanding marks.';
            if ($mode === 'primer_72h') {
                $finish_prompt = 'Show the exact same subject cleanly stripped to bare metal and coated in a flawless, uniform satin 2K anti-corrosion epoxy primer sealer (light grey matte automotive factory primer) inside a professional workshop bay.';
            } elseif ($mode === 'gloss_paint') {
                $finish_prompt = "Show the exact same vehicle/part fully restored and freshly painted in mirror-gloss oven-baked automotive finish ({$color}), completely rust-free with crisp clearcoat reflections and zero dents.";
            } elseif ($mode === 'powder_coat') {
                $finish_prompt = "Show the exact same automotive part cleanly blasted and finished in ultra-durable fresh electrostatic powder coat ({$color}) with crisp OEM factory surface uniformity.";
            }

            $subject_ctx = ($subject === 'single_part')
                ? ('Focus on this single automotive part (' . ($part_desc ? $part_desc : 'car panel, alloy wheel, caliper, chassis frame, or engine component') . ').')
                : ('This is a full-car body shell (' . ($part_desc ? $part_desc : 'complete vehicle exterior') . ').');

            $prompt = "You are a master automotive restoration visualizer for Fabrika Blast Egypt. {$subject_ctx} Transform ONLY the metal/painted vehicle surfaces in the uploaded photo while keeping the exact same camera angle, car make/model, geometry, wheels/tires, glass, background, and lighting identical. Target result: {$finish_prompt} Output a realistic before-to-after photograph.";

            $res = fabrika_call_gemini_rest('gemini-2.5-flash-image', [[
                'parts' => [
                    ['inlineData' => ['mimeType' => $mime, 'data' => $clean_b64]],
                    ['text' => $prompt],
                ],
            ]], ['responseModalities' => ['IMAGE', 'TEXT']]);

            if (!empty($res['error'])) {
                return fabrika_json_error($res['error'], (int) ($res['status'] ?? 500));
            }
            $data_url = fabrika_extract_gemini_image_data_url($res['data']);
            if (empty($data_url)) {
                return fabrika_json_error('لم يرجع نموذج الذكاء الاصطناعي صورة بعد التنفيذ.', 500);
            }
            return ['ok' => true, 'afterImageUrl' => $data_url, 'afterVideoUrl' => null];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/auth-status', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function () {
            $hash = get_option('fabrika_blast_admin_hash', '');
            return ['hasPasswordConfigured' => !empty($hash), 'usingEnvPasscode' => false];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/bootstrap-password', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function ($request) {
            $existing = get_option('fabrika_blast_admin_hash', '');
            if (!empty($existing)) {
                return fabrika_json_error('تم تعيين كلمة سر الإدارة مسبقاً.', 409);
            }
            $body = $request->get_json_params();
            $pw = (string) ($body['password'] ?? '');
            if (strlen($pw) < 6) {
                return fabrika_json_error('يجب أن لا تقل كلمة السر عن 6 أحرف.', 400);
            }
            update_option('fabrika_blast_admin_hash', password_hash($pw, PASSWORD_DEFAULT), false);
            $token = wp_generate_password(40, false);
            set_transient('fabrika_session_' . $token, true, 12 * HOUR_IN_SECONDS);
            return ['token' => $token];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/login', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $pw = (string) ($body['password'] ?? '');
            $hash = get_option('fabrika_blast_admin_hash', '');
            if (empty($hash) || !password_verify($pw, $hash)) {
                return fabrika_json_error('كلمة السر غير صحيحة.', 401);
            }
            $token = wp_generate_password(40, false);
            set_transient('fabrika_session_' . $token, true, 12 * HOUR_IN_SECONDS);
            return ['token' => $token];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/state', [
        'methods' => ['GET', 'PUT'],
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_bookings';
            $current = json_decode(get_option('fabrika_blast_state', '{}'), true);
            if (!is_array($current)) $current = [];

            if ($request->get_method() === 'PUT') {
                $body = $request->get_json_params();
                if (!is_array($body)) return fabrika_json_error('Invalid state payload.', 400);

                $allowed_keys = [
                    'seeded', 'siteConfig', 'services', 'gallery',
                    'beforeAfterPairs', 'adminSettings', 'aiCampaigns',
                    'socialIntegrations', 'socialPosts', 'bookings', 'inspections'
                ];
                foreach ($allowed_keys as $k) {
                    if (array_key_exists($k, $body)) {
                        $current[$k] = $body[$k];
                    }
                }
                if (!isset($current['seeded'])) $current['seeded'] = true;
                update_option('fabrika_blast_state', wp_json_encode($current), false);
                return ['ok' => true, 'updatedAt' => gmdate('c')];
            }

            $rows = $wpdb->get_results("SELECT payload FROM $table ORDER BY created_at DESC LIMIT 200", ARRAY_A);
            $db_bookings = [];
            foreach ($rows as $r) {
                $decoded = json_decode($r['payload'], true);
                if (is_array($decoded)) $db_bookings[] = $decoded;
            }
            if (!empty($db_bookings)) {
                $current['bookings'] = $db_bookings;
            }
            return $current;
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/change-password', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $current = (string) ($body['currentPassword'] ?? '');
            $next_pw = (string) ($body['newPassword'] ?? '');
            if (strlen($next_pw) < 6) {
                return fabrika_json_error('كلمة السر الجديدة يجب أن لا تقل عن 6 أحرف.', 400);
            }
            $hash = get_option('fabrika_blast_admin_hash', '');
            if (!empty($hash) && !password_verify($current, $hash)) {
                return fabrika_json_error('كلمة السر الحالية غير صحيحة.', 401);
            }
            update_option('fabrika_blast_admin_hash', password_hash($next_pw, PASSWORD_DEFAULT), false);
            $token = wp_generate_password(40, false);
            set_transient('fabrika_session_' . $token, true, 12 * HOUR_IN_SECONDS);
            return ['ok' => true, 'token' => $token];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/ai/generate', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $mode = sanitize_text_field((string) ($body['mode'] ?? ''));
            $payload = is_array($body['payload'] ?? null) ? $body['payload'] : [];

            $system = 'You are the executive AI strategist for Fabrika Blast (فابريكا بلاست) in Egypt — wet dustless soda & fine-glass blasting down to 85 micron factory steel without sanding or warping. Write practical Egyptian-market Arabic/English output ready for direct business execution.';
            $prompt = 'Task mode: ' . $mode . "\nInput context JSON:\n" . wp_json_encode($payload, JSON_UNESCAPED_UNICODE);
            $gen_cfg = [];

            if ($mode === 'pricing') {
                $prompt = "Analyze service pricing and suggest concrete EGP price, deposit, and upsell strategy for:\n" . wp_json_encode($payload, JSON_UNESCAPED_UNICODE) . "\nReturn valid JSON with fields: recommendedPriceEgp (number), depositEgp (number), marginAssessment (string), positioningHeadline (string), b2bBulkOffer (string), upsellAddons (array of strings).";
                $gen_cfg = ['responseMimeType' => 'application/json'];
            } elseif ($mode === 'social_pack') {
                $prompt = "Generate a multi-channel social media campaign pack for Fabrika Blast based on:\n" . wp_json_encode($payload, JSON_UNESCAPED_UNICODE) . "\nReturn valid JSON with fields: titleAr (string), facebookPost (string), instagramCaption (string), tiktokHookScript (string), whatsappBroadcast (string), hashtags (string), imagePrompt (string).";
                $gen_cfg = ['responseMimeType' => 'application/json'];
            } elseif ($mode === 'translate_bilingual') {
                $prompt = "Translate and localize automotive restoration copy accurately (AR & EN) preserving technical wet-blasting terms:\n" . wp_json_encode($payload, JSON_UNESCAPED_UNICODE) . "\nReturn valid JSON with keys ar (string) and en (string).";
                $gen_cfg = ['responseMimeType' => 'application/json'];
            }

            $res = fabrika_call_gemini_rest('gemini-2.5-flash', [[
                'parts' => [['text' => $prompt]],
            ]], $gen_cfg, $system);

            if (!empty($res['error'])) {
                return fabrika_json_error($res['error'], (int) ($res['status'] ?? 500));
            }
            $text = fabrika_extract_gemini_text($res['data']);
            if (in_array($mode, ['pricing', 'social_pack', 'translate_bilingual'], true)) {
                $parsed = json_decode($text, true);
                if (is_array($parsed)) {
                    return ['mode' => $mode, 'result' => $parsed];
                }
            }
            return ['mode' => $mode, 'result' => ['text' => $text]];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/ai/generate-image', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $prompt = sanitize_textarea_field((string) ($body['prompt'] ?? ''));
            $aspect = sanitize_text_field((string) ($body['aspectRatio'] ?? '4:3'));
            if (strlen($prompt) < 5) {
                return fabrika_json_error('يرجى كتابة وصف الصورة الإعلانية.', 400);
            }
            $full_prompt = "Commercial automotive photography for Fabrika Blast wet dustless soda blasting workshop in Egypt, {$aspect} framing, dark matte workshop lighting, golden amber highlights (#F5B800), bare 85-micron factory steel finish. {$prompt}";
            $res = fabrika_call_gemini_rest('gemini-2.5-flash-image', [[
                'parts' => [['text' => $full_prompt]],
            ]], ['responseModalities' => ['IMAGE', 'TEXT']]);

            if (!empty($res['error'])) {
                return fabrika_json_error($res['error'], (int) ($res['status'] ?? 500));
            }
            $data_url = fabrika_extract_gemini_image_data_url($res['data']);
            if (empty($data_url)) {
                return fabrika_json_error('تعذر توليد الصورة بالذكاء الاصطناعي.', 500);
            }
            return ['imageUrl' => $data_url];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/ai/generate-video', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function () {
            return fabrika_json_error('توليد الفيديو عبر Veo يتطلب تشغيل خادم Node.js المدفوع أو رفع الفيديو مباشرة من لوحة التحكم.', 501);
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/integrations/publish-social', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $safe_webhook = fabrika_validate_safe_webhook($body['webhookUrl'] ?? '');
            $dispatch = [];

            if ($safe_webhook) {
                $resp = wp_remote_post($safe_webhook, [
                    'timeout' => 10,
                    'headers' => ['Content-Type' => 'application/json'],
                    'body' => wp_json_encode($body),
                ]);
                $dispatch[] = [
                    'target' => 'Webhook',
                    'status' => is_wp_error($resp) ? 'failed' : 'sent',
                    'detail' => is_wp_error($resp) ? $resp->get_error_message() : ('HTTP ' . wp_remote_retrieve_response_code($resp)),
                ];
            }

            $post = [
                'id' => 'sp-' . time(),
                'title' => sanitize_text_field((string) ($body['title'] ?? 'Fabrika Blast Post')),
                'channels' => is_array($body['channels'] ?? null) ? array_map('sanitize_text_field', $body['channels']) : ['Facebook'],
                'caption' => sanitize_textarea_field((string) ($body['caption'] ?? '')),
                'mediaType' => sanitize_text_field((string) ($body['mediaType'] ?? 'text')),
                'mediaUrl' => esc_url_raw((string) ($body['mediaUrl'] ?? '')),
                'status' => !empty($dispatch) ? 'published' : 'queued',
                'dispatchResults' => $dispatch,
                'createdAt' => gmdate('c'),
            ];

            $state = json_decode(get_option('fabrika_blast_state', '{}'), true);
            if (!is_array($state)) $state = [];
            $posts = is_array($state['socialPosts'] ?? null) ? $state['socialPosts'] : [];
            array_unshift($posts, $post);
            $state['socialPosts'] = array_slice($posts, 0, 100);
            update_option('fabrika_blast_state', wp_json_encode($state), false);

            return ['ok' => true, 'postRecord' => $post, 'dispatchResults' => $dispatch];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/integrations/send-whatsapp', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $body = $request->get_json_params();
            $recipients = is_array($body['recipients'] ?? null) ? $body['recipients'] : [];
            $msg = (string) ($body['message'] ?? '');

            $wa_token = trim((string) get_option('fabrika_blast_wa_token', ''));
            $wa_phone_id = trim((string) get_option('fabrika_blast_wa_phone_id', ''));
            $mode = sanitize_text_field((string) ($body['mode'] ?? 'auto'));

            $results = [];
            foreach ($recipients as $phone) {
                $clean = preg_replace('/[^0-9]/', '', (string) $phone);
                if (empty($clean)) continue;
                if (strpos($clean, '0') === 0) $clean = '2' . $clean;

                $status = 'ready_wa_me';
                if (($mode === 'cloud_api' || ($mode === 'auto' && !empty($wa_token) && !empty($wa_phone_id))) && !empty($wa_token) && !empty($wa_phone_id)) {
                    $wa_resp = wp_remote_post('https://graph.facebook.com/v21.0/' . rawurlencode($wa_phone_id) . '/messages', [
                        'timeout' => 10,
                        'headers' => [
                            'Authorization' => 'Bearer ' . $wa_token,
                            'Content-Type' => 'application/json',
                        ],
                        'body' => wp_json_encode([
                            'messaging_product' => 'whatsapp',
                            'to' => $clean,
                            'type' => 'text',
                            'text' => ['body' => $msg],
                        ]),
                    ]);
                    $status = (!is_wp_error($wa_resp) && wp_remote_retrieve_response_code($wa_resp) < 300)
                        ? 'sent_cloud_api'
                        : 'cloud_api_failed';
                }

                $results[] = [
                    'phone' => $clean,
                    'status' => $status,
                    'waLink' => 'https://wa.me/' . $clean . '?text=' . rawurlencode($msg),
                ];
            }
            return ['ok' => true, 'count' => count($results), 'results' => $results];
        },
    ]);

    // --- 3D Photogrammetry & Metrology Inspection Routes ---
    register_rest_route('fabrika-blast/v1', '/admin/inspections', [
        'methods' => ['GET', 'POST'],
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_inspections';

            if ($request->get_method() === 'GET') {
                $rows = $wpdb->get_results("SELECT payload FROM $table ORDER BY updated_at DESC LIMIT 100", ARRAY_A);
                $list = [];
                foreach ($rows as $r) {
                    $decoded = json_decode($r['payload'], true);
                    if (is_array($decoded)) $list[] = $decoded;
                }
                return ['inspections' => $list];
            }

            $body = $request->get_json_params();
            $id = fabrika_sanitize_id('insp-' . time() . '-' . wp_rand(100, 999));
            $year = (int) ($body['vehicleYear'] ?? gmdate('Y'));
            $ticket = [
                'id' => $id,
                'ticketCode' => '3D-' . strtoupper(substr(md5($id), 0, 5)),
                'customerName' => sanitize_text_field((string) ($body['customerName'] ?? '')),
                'phone' => sanitize_text_field((string) ($body['phone'] ?? '')),
                'vehicleMake' => sanitize_text_field((string) ($body['vehicleMake'] ?? '')),
                'vehicleModel' => sanitize_text_field((string) ($body['vehicleModel'] ?? '')),
                'vehicleYear' => $year,
                'vinChassis' => sanitize_text_field((string) ($body['vinChassis'] ?? '')),
                'referenceMeshId' => sanitize_text_field((string) ($body['referenceMeshId'] ?? 'sedan_midsize_v1')),
                'stage' => sanitize_text_field((string) ($body['stage'] ?? 'pre_blast')),
                'status' => 'created',
                'toleranceMm' => max(1.0, min(10.0, (float) ($body['toleranceMm'] ?? 3.0))),
                'arucoMarkersDetected' => 0,
                'sharpFramesCount' => 0,
                'uploadedChunks' => 0,
                'totalChunks' => 0,
                'notes' => sanitize_textarea_field((string) ($body['notes'] ?? '')),
                'createdAt' => gmdate('c'),
                'updatedAt' => gmdate('c'),
            ];

            $wpdb->replace($table, [
                'id' => $id,
                'payload' => wp_json_encode($ticket),
                'updated_at' => current_time('mysql'),
            ]);
            return ['ok' => true, 'inspection' => $ticket];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/inspections/(?P<id>[a-zA-Z0-9_-]+)', [
        'methods' => 'DELETE',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_inspections';
            $id = fabrika_sanitize_id($request['id']);
            if (empty($id)) return fabrika_json_error('Invalid ticket ID.', 400);
            $wpdb->delete($table, ['id' => $id]);
            return ['ok' => true];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/inspections/(?P<id>[a-zA-Z0-9_-]+)/upload-chunk', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_inspections';
            $id = fabrika_sanitize_id($request['id']);
            $row = $wpdb->get_row($wpdb->prepare("SELECT payload FROM $table WHERE id = %s", $id), ARRAY_A);
            if (!$row) return fabrika_json_error('Inspection ticket not found.', 404);
            $ticket = json_decode($row['payload'], true);

            $body = $request->get_json_params();
            $chunk_idx = max(0, (int) ($body['chunkIndex'] ?? 0));
            $total_chunks = max(1, (int) ($body['totalChunks'] ?? 1));
            $is_frame = !empty($body['frameDataUrl']);

            $scan_dir = fabrika_get_scans_base_dir() . '/' . $id;
            if (!file_exists($scan_dir)) wp_mkdir_p($scan_dir);

            if ($is_frame) {
                $b64 = preg_replace('/^data:[^;]+;base64,/', '', (string) $body['frameDataUrl']);
                $bin = base64_decode($b64, true);
                if ($bin !== false) {
                    file_put_contents($scan_dir . '/frame_' . sprintf('%04d', $chunk_idx) . '.jpg', $bin);
                }
            } elseif (!empty($body['chunkBase64'])) {
                $b64 = preg_replace('/^data:[^;]+;base64,/', '', (string) $body['chunkBase64']);
                $bin = base64_decode($b64, true);
                if ($bin !== false) {
                    file_put_contents($scan_dir . '/chunk_' . sprintf('%05d', $chunk_idx) . '.bin', $bin);
                }
            }

            $ticket['uploadedChunks'] = max((int) ($ticket['uploadedChunks'] ?? 0), $chunk_idx + 1);
            $ticket['totalChunks'] = $total_chunks;
            if (!empty($body['sharpFramesCount'])) {
                $ticket['sharpFramesCount'] = (int) $body['sharpFramesCount'];
            }
            if (!empty($body['arucoMarkersDetected'])) {
                $ticket['arucoMarkersDetected'] = (int) $body['arucoMarkersDetected'];
            }
            $ticket['status'] = ($ticket['uploadedChunks'] >= $total_chunks) ? 'ready_for_analysis' : 'uploading';
            $ticket['updatedAt'] = gmdate('c');

            $wpdb->replace($table, [
                'id' => $id,
                'payload' => wp_json_encode($ticket),
                'updated_at' => current_time('mysql'),
            ]);
            return ['ok' => true, 'inspection' => $ticket];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/inspections/(?P<id>[a-zA-Z0-9_-]+)/upload-glb', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_inspections';
            $id = fabrika_sanitize_id($request['id']);
            $row = $wpdb->get_row($wpdb->prepare("SELECT payload FROM $table WHERE id = %s", $id), ARRAY_A);
            if (!$row) return fabrika_json_error('Inspection ticket not found.', 404);
            $ticket = json_decode($row['payload'], true);

            $body = $request->get_json_params();
            $b64 = preg_replace('/^data:[^;]+;base64,/', '', (string) ($body['glbBase64'] ?? ''));
            $bin = base64_decode($b64, true);
            if ($bin === false || strlen($bin) < 16) {
                return fabrika_json_error('ملف GLB غير صالح.', 400);
            }

            $scan_dir = fabrika_get_scans_base_dir() . '/' . $id;
            if (!file_exists($scan_dir)) wp_mkdir_p($scan_dir);
            file_put_contents($scan_dir . '/model.glb', $bin);

            $ticket['glbReady'] = true;
            $ticket['updatedAt'] = gmdate('c');
            $wpdb->replace($table, [
                'id' => $id,
                'payload' => wp_json_encode($ticket),
                'updated_at' => current_time('mysql'),
            ]);
            return ['ok' => true, 'inspection' => $ticket];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/inspections/(?P<id>[a-zA-Z0-9_-]+)/glb', [
        'methods' => 'GET',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            $id = fabrika_sanitize_id($request['id']);
            $glb_file = fabrika_get_scans_base_dir() . '/' . $id . '/model.glb';
            if (!file_exists($glb_file)) {
                return fabrika_json_error('GLB file not uploaded yet.', 404);
            }
            header('Content-Type: model/gltf-binary');
            header('Content-Length: ' . filesize($glb_file));
            readfile($glb_file);
            exit;
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/admin/inspections/(?P<id>[a-zA-Z0-9_-]+)/analyze', [
        'methods' => 'POST',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function ($request) {
            global $wpdb;
            $table = $wpdb->prefix . 'fabrika_inspections';
            $id = fabrika_sanitize_id($request['id']);
            $row = $wpdb->get_row($wpdb->prepare("SELECT payload FROM $table WHERE id = %s", $id), ARRAY_A);
            if (!$row) return fabrika_json_error('Inspection ticket not found.', 404);
            $ticket = json_decode($row['payload'], true);

            $body = $request->get_json_params();
            $tol = max(1.0, min(10.0, (float) ($body['toleranceMm'] ?? ($ticket['toleranceMm'] ?? 3.0))));
            $scan_dir = fabrika_get_scans_base_dir() . '/' . $id;

            $parts = [['text' => "Analyze automotive chassis/body 3D inspection frames for {$ticket['vehicleMake']} {$ticket['vehicleModel']} ({$ticket['vehicleYear']}). Reference tolerance: {$tol} mm. Return valid JSON matching schema: {maxDeviationMm: number, affectedSurfacePercent: number, arucoScaleConfidence: number, verdictAr: string, verdictEn: string, summaryAr: string, summaryEn: string, zoneReadings: [{zoneId: string, zoneLabelAr: string, zoneLabelEn: string, deviationMm: number, status: 'green'|'yellow'|'red', diagnosisAr: string, diagnosisEn: string}] }."]];

            if (is_dir($scan_dir)) {
                $frames = glob($scan_dir . '/frame_*.jpg');
                if (is_array($frames)) {
                    $frames = array_slice($frames, 0, 4);
                    foreach ($frames as $f) {
                        $raw = file_get_contents($f);
                        if ($raw !== false) {
                            $parts[] = ['inlineData' => ['mimeType' => 'image/jpeg', 'data' => base64_encode($raw)]];
                        }
                    }
                }
            }

            $res = fabrika_call_gemini_rest('gemini-2.5-flash', [['parts' => $parts]], [
                'responseMimeType' => 'application/json',
            ]);
            if (!empty($res['error'])) {
                return fabrika_json_error($res['error'], (int) ($res['status'] ?? 500));
            }
            $report = json_decode(fabrika_extract_gemini_text($res['data']), true);
            if (!is_array($report)) {
                return fabrika_json_error('تعذر تحليل التقرير الهندسي.', 500);
            }

            $ticket['status'] = 'completed';
            $ticket['toleranceMm'] = $tol;
            $ticket['report'] = $report;
            $ticket['updatedAt'] = gmdate('c');

            $wpdb->replace($table, [
                'id' => $id,
                'payload' => wp_json_encode($ticket),
                'updated_at' => current_time('mysql'),
            ]);
            return ['ok' => true, 'inspection' => $ticket];
        },
    ]);

    register_rest_route('fabrika-blast/v1', '/export/wordpress-bundle', [
        'methods' => 'GET',
        'permission_callback' => 'fabrika_verify_admin_token',
        'callback' => function () {
            $state = get_option('fabrika_blast_state', '{}');
            return new WP_REST_Response($state, 200, [
                'Content-Type' => 'application/json; charset=utf-8',
                'Content-Disposition' => 'attachment; filename="fabrika-blast-wordpress-state-backup.json"',
            ]);
        },
    ]);
});

add_action('admin_menu', function () {
    add_menu_page(
        'Fabrika Blast',
        'Fabrika Blast',
        'manage_options',
        'fabrika-blast-wp',
        function () {
            if (!current_user_can('manage_options')) {
                return;
            }
            if (isset($_POST['fb_save_settings']) && check_admin_referer('fb_wp_settings')) {
                update_option('fabrika_blast_gemini_key', sanitize_text_field((string) ($_POST['fb_gemini_key'] ?? '')), false);
                update_option('fabrika_blast_wa_token', sanitize_text_field((string) ($_POST['fb_wa_token'] ?? '')), false);
                update_option('fabrika_blast_wa_phone_id', sanitize_text_field((string) ($_POST['fb_wa_phone_id'] ?? '')), false);
                update_option('fabrika_blast_paymob_key', sanitize_text_field((string) ($_POST['fb_paymob_key'] ?? '')), false);
                update_option('fabrika_blast_fawry_key', sanitize_text_field((string) ($_POST['fb_fawry_key'] ?? '')), false);
                echo '<div class="updated"><p>تم حفظ إعدادات فابريكا بلاست بنجاح (Saved successfully).</p></div>';
            }

            $gemini = esc_attr((string) get_option('fabrika_blast_gemini_key', ''));
            $wa_token = esc_attr((string) get_option('fabrika_blast_wa_token', ''));
            $wa_phone = esc_attr((string) get_option('fabrika_blast_wa_phone_id', ''));
            $paymob = esc_attr((string) get_option('fabrika_blast_paymob_key', ''));
            $fawry = esc_attr((string) get_option('fabrika_blast_fawry_key', ''));
            $site_url = esc_url(home_url('/'));

            echo '<div class="wrap" dir="rtl" style="font-family: Cairo, Tahoma, sans-serif;">';
            echo '<h1>منصة فابريكا بلاست (Fabrika Blast Platform)</h1>';
            echo '<p>الرابط المباشر للمنصة: <a href="' . $site_url . '" target="_blank">' . $site_url . '</a> | الكود المختصر لأي صفحة: <code>[fabrika_blast_platform]</code></p>';
            echo '<p>للدخول إلى لوحة تحكم المنصة نفسها (إدارة الأسعار، الذكاء الاصطناعي، الفحص ثلاثي الأبعاد 3D، والنشر): اضغط على <strong>أيقونة القفل في أسفل الفوتر</strong> داخل الموقع.</p>';
            echo '<form method="post">';
            wp_nonce_field('fb_wp_settings');
            echo '<table class="form-table">';
            echo '<tr><th>مفتاح Gemini AI API (للذكاء الاصطناعي والمحاكي)</th><td><input type="password" name="fb_gemini_key" value="' . $gemini . '" class="regular-text" dir="ltr" /></td></tr>';
            echo '<tr><th>WhatsApp Cloud API Token</th><td><input type="password" name="fb_wa_token" value="' . $wa_token . '" class="regular-text" dir="ltr" /></td></tr>';
            echo '<tr><th>WhatsApp Phone Number ID</th><td><input type="text" name="fb_wa_phone_id" value="' . $wa_phone . '" class="regular-text" dir="ltr" /></td></tr>';
            echo '<tr><th>Paymob API Key</th><td><input type="password" name="fb_paymob_key" value="' . $paymob . '" class="regular-text" dir="ltr" /></td></tr>';
            echo '<tr><th>Fawry Security Key</th><td><input type="password" name="fb_fawry_key" value="' . $fawry . '" class="regular-text" dir="ltr" /></td></tr>';
            echo '</table>';
            echo '<p><button type="submit" name="fb_save_settings" class="button button-primary">حفظ الإعدادات (Save Settings)</button></p>';
            echo '</form></div>';
        },
        'dashicons-car',
        30
    );
});
`;
}

function buildFullPageTemplatePhp(
  tags: ParsedBundleTags,
  phpBaseUrlExpr: string,
  includeWpHooks: boolean
): string {
  return `<?php
/**
 * Template Name: Fabrika Blast Full Platform
 */
if (!defined('ABSPATH')) exit;
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo esc_html(get_bloginfo('name')); ?> | فابريكا بلاست — Fabrika Blast</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&family=Outfit:wght@500;600;700&display=swap" rel="stylesheet" />
  ${includeWpHooks ? '<?php wp_head(); ?>' : ''}
  ${tags.stylesHtml}
  ${tags.preloadHtml}
  <style>
    html, body { background-color: #0E1014 !important; color: #F3F4F6 !important; margin: 0; padding: 0; }
  </style>
</head>
<body class="bg-[#0E1014] text-[#F3F4F6] antialiased">
  <div id="root"></div>
  <script>
    window.__FABRIKA_WP_API__ = <?php echo wp_json_encode(rest_url('fabrika-blast/v1')); ?>;
    window.__FABRIKA_ASSET_BASE__ = <?php echo wp_json_encode(${phpBaseUrlExpr} . 'assets/'); ?>;
  </script>
  ${tags.scriptsHtml}
  ${includeWpHooks ? '<?php wp_footer(); ?>' : ''}
</body>
</html>
`;
}

function buildWordPressThemeFiles(tags: ParsedBundleTags): Record<string, string> {
  const styleCss = `/*
Theme Name: Fabrika Blast Platform (فابريكا بلاست)
Theme URI: https://fabrikablast.eg
Author: Fabrika Blast
Author URI: https://fabrikablast.eg
Description: Official Full-Stack WordPress Theme for Fabrika Blast Egypt — Wet Dustless Blasting platform, AI Before/After Simulator, 3D Photogrammetry Inspection, Booking & Egyptian Payment Gateways, Social/WhatsApp Suite, and Full Admin Control Panel.
Version: 2.1.0
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
License: Proprietary / Commercial
Text Domain: fabrika-blast
*/

html, body {
  background-color: #0E1014;
  color: #F3F4F6;
  margin: 0;
  padding: 0;
  font-family: 'Cairo', system-ui, sans-serif;
}
`;

  const functionsPhp = `<?php
if (!defined('ABSPATH')) {
    exit;
}

define('FABRIKA_THEME_VERSION', '2.1.0');
define('FABRIKA_THEME_DIR', trailingslashit(get_template_directory()));
define('FABRIKA_THEME_URL', trailingslashit(get_template_directory_uri()));

require_once FABRIKA_THEME_DIR . 'inc/fabrika-rest-api.php';

add_action('after_switch_theme', function () {
    fabrika_blast_install_db_and_seed(FABRIKA_THEME_DIR . 'data/initial-state.json');
});

add_action('init', function () {
    fabrika_blast_ensure_ready(FABRIKA_THEME_DIR . 'data/initial-state.json');
});

add_action('after_setup_theme', function () {
    add_theme_support('title-tag');
    add_theme_support('post-thumbnails');
    add_theme_support('html5', ['search-form', 'gallery', 'caption', 'style', 'script']);
});

add_filter('theme_page_templates', function ($templates) {
    $templates['templates/fabrika-blast-fullpage.php'] = 'Fabrika Blast Full Platform (فابريكا بلاست)';
    return $templates;
});

add_shortcode('fabrika_blast_platform', function () {
    ob_start();
    ?>
    <div id="fabrika-blast-wp-root">
      <div id="root"></div>
    </div>
    ${tags.stylesHtml}
    ${tags.preloadHtml}
    <script>
      window.__FABRIKA_WP_API__ = <?php echo wp_json_encode(rest_url('fabrika-blast/v1')); ?>;
      window.__FABRIKA_ASSET_BASE__ = <?php echo wp_json_encode(FABRIKA_THEME_URL . 'assets/'); ?>;
    </script>
    ${tags.scriptsHtml}
    <?php
    return ob_get_clean();
});
`;

  const frontPagePhp = `<?php
if (!defined('ABSPATH')) exit;
require FABRIKA_THEME_DIR . 'templates/fabrika-blast-fullpage.php';
`;

  const readmeTheme = `====================================================================
FABRIKA BLAST — WORDPRESS THEME (ثيم ووردبريس كامل وجاهز للتركيب)
====================================================================

طريقة التركيب كثيم ووردبريس أصلي (خطوتان فقط):
1. من لوحة تحكم ووردبريس: المظهر (Appearance) <- قوالب (Themes) <- أضف جديد (Add New) <- رفع قالب (Upload Theme).
2. ارفع ملف fabrika-blast-wordpress-theme.zip ثم اضغط «تثبيت الآن» ثم «تفعيل (Activate)».
   سيعمل الموقع فوراً بنفس التصميم والواجهة الكاملة وبنفس كل الإمكانيات على الصفحة الرئيسية!

إعداد الذكاء الاصطناعي والواتساب:
- من قائمة ووردبريس الجانبية افتح "Fabrika Blast" وأضف مفتاح Gemini API ومفاتيح WhatsApp Cloud API.
- وللدخول إلى لوحة تحكم المنصة نفسها (الأسعار، المحاكي، الفحص ثلاثي الأبعاد، النشر، الحجوزات):
  انزل إلى الفوتر واضغط على أيقونة القفل الصغيرة في الأسفل وأنشئ كلمة سر الإدارة.

WordPress Theme Installation (English):
1. WordPress Admin -> Appearance -> Themes -> Add New -> Upload Theme.
2. Upload fabrika-blast-wordpress-theme.zip, click Install Now, then Activate.
3. Add your Gemini / WhatsApp / Payment keys under the "Fabrika Blast" menu in WordPress Admin.
4. Click the discreet lock icon in the footer of your live site to set your admin password and manage the full platform.
`;

  return {
    'style.css': styleCss,
    'functions.php': functionsPhp,
    'front-page.php': frontPagePhp,
    'index.php': frontPagePhp,
    'home.php': frontPagePhp,
    'page.php': frontPagePhp,
    '404.php': frontPagePhp,
    'inc/fabrika-rest-api.php': buildSharedRestApiPhp(),
    'templates/fabrika-blast-fullpage.php': buildFullPageTemplatePhp(tags, 'FABRIKA_THEME_URL', true),
    'README-THEME.txt': readmeTheme,
  };
}

function buildWordPressPluginFiles(tags: ParsedBundleTags): Record<string, string> {
  const pluginPhp = `<?php
/**
 * Plugin Name: Fabrika Blast Platform (فابريكا بلاست)
 * Plugin URI: https://fabrikablast.eg
 * Description: Full bilingual Fabrika Blast web platform, AI Before/After Simulator, 3D Metrology Inspection, Booking & Egyptian Payment Checkout, Social/WhatsApp Marketing, and Complete Admin Control Panel.
 * Version: 2.1.0
 * Author: Fabrika Blast
 * Text Domain: fabrika-blast
 */

if (!defined('ABSPATH')) {
    exit;
}

define('FABRIKA_BLAST_VERSION', '2.1.0');
define('FABRIKA_BLAST_DIR', plugin_dir_path(__FILE__));
define('FABRIKA_BLAST_URL', plugin_dir_url(__FILE__));

require_once FABRIKA_BLAST_DIR . 'inc/fabrika-rest-api.php';

register_activation_hook(__FILE__, function () {
    fabrika_blast_install_db_and_seed(FABRIKA_BLAST_DIR . 'data/initial-state.json');
});

add_action('init', function () {
    fabrika_blast_ensure_ready(FABRIKA_BLAST_DIR . 'data/initial-state.json');
});

add_filter('theme_page_templates', function ($templates) {
    $templates['fabrika-blast-fullpage.php'] = 'Fabrika Blast Full Platform (فابريكا بلاست)';
    return $templates;
});

add_filter('template_include', function ($template) {
    if (is_page()) {
        $slug = get_page_template_slug(get_the_ID());
        if ($slug === 'fabrika-blast-fullpage.php') {
            return FABRIKA_BLAST_DIR . 'templates/fabrika-blast-fullpage.php';
        }
    }
    return $template;
});

add_shortcode('fabrika_blast_platform', function () {
    $plugin_url = esc_url(FABRIKA_BLAST_URL);
    ob_start();
    ?>
    <div id="fabrika-blast-wp-root" data-wp-base="<?php echo $plugin_url; ?>">
      <div id="root"></div>
    </div>
    ${tags.stylesHtml}
    ${tags.preloadHtml}
    <script>
      window.__FABRIKA_WP_API__ = <?php echo wp_json_encode(rest_url('fabrika-blast/v1')); ?>;
      window.__FABRIKA_ASSET_BASE__ = <?php echo wp_json_encode(FABRIKA_BLAST_URL . 'assets/'); ?>;
    </script>
    ${tags.scriptsHtml}
    <?php
    return ob_get_clean();
});
`;

  const readmePlugin = `====================================================================
FABRIKA BLAST — WORDPRESS PLUGIN (إضافة ووردبريس كاملة لأي قالب)
====================================================================

طريقة التركيب كإضافة على ثيم ووردبريس الحالي:
1. ادخل إلى لوحة تحكم ووردبريس -> إضافات (Plugins) -> أضف جديد (Add New) -> رفع إضافة (Upload Plugin).
2. ارفع ملف fabrika-blast-wordpress-plugin.zip ثم اضغط «تثبيت الآن» ثم «تفعيل الإضافة».
3. أنشئ صفحة جديدة في ووردبريس (Pages -> Add New):
   - اختر قالب الصفحة (Page Template): "Fabrika Blast Full Platform" لعرض المنصة كاملة بنفس التصميم الأصلي 100%،
   - أو ضع الكود المختصر التالي داخل الصفحة: [fabrika_blast_platform]
4. اجعل هذه الصفحة الصفحة الرئيسية للموقع من (الإعدادات -> القراءة -> صفحة ثابتة).
5. من قائمة ووردبريس الجانبية افتح "Fabrika Blast" لإدخال مفتاح Gemini API، واضغط أيقونة القفل أسفل الفوتر لفتح لوحة التحكم.
`;

  return {
    'fabrika-blast-platform.php': pluginPhp,
    'inc/fabrika-rest-api.php': buildSharedRestApiPhp(),
    'templates/fabrika-blast-fullpage.php': buildFullPageTemplatePhp(tags, 'FABRIKA_BLAST_URL', true),
    'README-WORDPRESS.txt': readmePlugin,
  };
}

function buildStaticIndexHtml(rawHtml: string, initialStateJson: string): string {
  const safeJson = initialStateJson.replace(/<\/script/gi, '<\\/script');
  const injection = `<script>
    window.__FABRIKA_ASSET_BASE__ = './assets/';
    window.__FABRIKA_STATIC_STATE__ = ${safeJson};
  </script>`;

  if (rawHtml.includes('</head>')) {
    return rawHtml.replace('</head>', `${injection}\n</head>`);
  }
  return `${injection}\n${rawHtml}`;
}

function appendDirectoryIfExists(archive: ZipArchive, dirPath: string, zipPrefix: string): void {
  if (fs.existsSync(dirPath)) {
    archive.directory(dirPath, zipPrefix);
  }
}

function appendSourceProject(archive: ZipArchive, rootDir: string, prefix: string): void {
  appendDirectoryIfExists(archive, path.join(rootDir, 'src'), `${prefix}/src`);
  appendDirectoryIfExists(archive, path.join(rootDir, 'server'), `${prefix}/server`);
  appendDirectoryIfExists(archive, path.join(rootDir, 'public'), `${prefix}/public`);

  const rootFiles = [
    'package.json',
    'index.html',
    'server.ts',
    'tsconfig.json',
    'vite.config.ts',
    '.env.example',
    'firestore.rules',
    'firebase-blueprint.json',
  ];
  for (const rootFile of rootFiles) {
    const fp = path.resolve(rootDir, rootFile);
    if (fs.existsSync(fp)) {
      archive.file(fp, { name: `${prefix}/${rootFile}` });
    }
  }
}

function appendBuiltAndPublicAssets(archive: ZipArchive, wpDistDir: string, rootDir: string, assetsPrefix: string): void {
  const builtAssetsDir = path.join(wpDistDir, 'assets');
  appendDirectoryIfExists(archive, builtAssetsDir, assetsPrefix);
  // Only copy public/assets if Vite didn't already copy public/assets/aistudio into wpDistDir/assets
  const builtAiStudioDir = path.join(builtAssetsDir, 'aistudio');
  if (!fs.existsSync(builtAiStudioDir)) {
    appendDirectoryIfExists(archive, path.resolve(rootDir, 'public', 'assets'), assetsPrefix);
  }
}

async function buildThemeArchiveBuffer(rootDir: string, wpDistDir: string, initialStateJson: string): Promise<Buffer> {
  const tags = parseBuiltIndexTags(wpDistDir, 'FABRIKA_THEME_URL');
  const files = buildWordPressThemeFiles(tags);

  const chunks: Buffer[] = [];
  const stream = new PassThrough();
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err: Error) => stream.destroy(err));
  archive.pipe(stream);

  const themeRoot = 'fabrika-blast';
  for (const [relPath, content] of Object.entries(files)) {
    archive.append(content, { name: `${themeRoot}/${relPath}` });
  }
  archive.append(initialStateJson, { name: `${themeRoot}/data/initial-state.json` });

  const screenshotSrc = path.resolve(rootDir, 'public', 'assets', 'aistudio', 'image_58acf0e1_af8c2f91.jpg');
  if (fs.existsSync(screenshotSrc)) {
    archive.file(screenshotSrc, { name: `${themeRoot}/screenshot.jpg` });
  }

  appendBuiltAndPublicAssets(archive, wpDistDir, rootDir, `${themeRoot}/assets`);

  await archive.finalize();
  return done;
}

async function buildPluginArchiveBuffer(rootDir: string, wpDistDir: string, initialStateJson: string): Promise<Buffer> {
  const tags = parseBuiltIndexTags(wpDistDir, 'FABRIKA_BLAST_URL');
  const files = buildWordPressPluginFiles(tags);

  const chunks: Buffer[] = [];
  const stream = new PassThrough();
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err: Error) => stream.destroy(err));
  archive.pipe(stream);

  const pluginRoot = 'fabrika-blast-platform';
  for (const [relPath, content] of Object.entries(files)) {
    archive.append(content, { name: `${pluginRoot}/${relPath}` });
  }
  archive.append(initialStateJson, { name: `${pluginRoot}/data/initial-state.json` });

  appendBuiltAndPublicAssets(archive, wpDistDir, rootDir, `${pluginRoot}/assets`);

  await archive.finalize();
  return done;
}

export async function streamWordPressBundle({
  rootDir,
  res,
  initialStateJson,
  format = 'theme',
}: ExportOptions): Promise<void> {
  const wpDistDir = await ensureFreshWpBundle(rootDir);

  if (format === 'theme') {
    const zipBuffer = await buildThemeArchiveBuffer(rootDir, wpDistDir, initialStateJson);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="fabrika-blast-wordpress-theme.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
    return;
  }

  if (format === 'plugin') {
    const zipBuffer = await buildPluginArchiveBuffer(rootDir, wpDistDir, initialStateJson);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="fabrika-blast-wordpress-plugin.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
    return;
  }

  const rawDistHtml = fs.readFileSync(path.join(wpDistDir, 'index.html'), 'utf-8');
  const staticIndexHtml = buildStaticIndexHtml(rawDistHtml, initialStateJson);
  const htaccess = `<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteRule ^index\\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
<IfModule mod_mime.c>
  AddType application/javascript .js .mjs
  AddType model/gltf-binary .glb
</IfModule>
`;
  const netlifyRedirects = `/* /index.html 200\n`;
  const vercelJson = JSON.stringify({ rewrites: [{ source: '/(.*)', destination: '/index.html' }] }, null, 2);

  if (format === 'static') {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="fabrika-blast-static-web.zip"');

    const archive = new ZipArchive({ zlib: { level: 9 } });
    archive.on('error', (err: Error) => {
      console.error('Static ZIP export error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'تعذر إنشاء نسخة الاستضافة المستقلة.' });
    });
    archive.pipe(res);

    const staticRoot = 'fabrika-blast-static-web';
    archive.append(staticIndexHtml, { name: `${staticRoot}/index.html` });
    archive.append(htaccess, { name: `${staticRoot}/.htaccess` });
    archive.append(netlifyRedirects, { name: `${staticRoot}/_redirects` });
    archive.append(vercelJson, { name: `${staticRoot}/vercel.json` });
    archive.append(
      'Upload the contents of this folder directly to cPanel public_html, Netlify, Vercel, or Cloudflare Pages.\n',
      { name: `${staticRoot}/README-HOSTING.txt` }
    );
    appendBuiltAndPublicAssets(archive, wpDistDir, rootDir, `${staticRoot}/assets`);

    await archive.finalize();
    return;
  }

  // format === 'complete': Master Multi-Platform Bundle (WP Theme ZIP + WP Plugin ZIP + Static Web + Full Node.js Source)
  const [themeZip, pluginZip] = await Promise.all([
    buildThemeArchiveBuffer(rootDir, wpDistDir, initialStateJson),
    buildPluginArchiveBuffer(rootDir, wpDistDir, initialStateJson),
  ]);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="fabrika-blast-complete-multiplatform.zip"');

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err: Error) => {
    console.error('Complete bundle export error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'تعذر إنشاء الحزمة الشاملة.' });
    }
  });

  archive.pipe(res);

  const masterRoot = 'fabrika-blast-complete-package';

  // 1. Ready-to-upload WordPress Theme ZIP
  archive.append(themeZip, { name: `${masterRoot}/1-wordpress-theme/fabrika-blast-wordpress-theme.zip` });

  // 2. Ready-to-upload WordPress Plugin ZIP
  archive.append(pluginZip, { name: `${masterRoot}/2-wordpress-plugin/fabrika-blast-wordpress-plugin.zip` });

  // 3. Static cPanel / Apache / Nginx / Netlify / Vercel Hosting Bundle
  const staticPrefix = `${masterRoot}/3-static-cpanel-netlify-vercel`;
  archive.append(staticIndexHtml, { name: `${staticPrefix}/index.html` });
  archive.append(htaccess, { name: `${staticPrefix}/.htaccess` });
  archive.append(netlifyRedirects, { name: `${staticPrefix}/_redirects` });
  archive.append(vercelJson, { name: `${staticPrefix}/vercel.json` });
  appendBuiltAndPublicAssets(archive, wpDistDir, rootDir, `${staticPrefix}/assets`);

  // 4. Full Node.js + Express + React Original Source Project (VPS / Docker / Cloud Run)
  appendSourceProject(archive, rootDir, `${masterRoot}/4-nodejs-fullstack-source`);

  archive.append(
    `==========================================================================
FABRIKA BLAST — COMPLETE MULTI-PLATFORM EXPORT PACKAGE
الحزمة الشاملة لتشغيل منصة فابريكا بلاست على ووردبريس وجميع المنصات
==========================================================================

1) للتركيب على ووردبريس كثيم كامل (الأسهل والموصى به):
   - المظهر (Appearance) -> قوالب (Themes) -> أضف جديد -> رفع قالب
   - ارفع الملف الجاهز: 1-wordpress-theme/fabrika-blast-wordpress-theme.zip
   - اضغط «تفعيل» وستظهر المنصة كاملة بنفس التصميم واللوحة والذكاء الاصطناعي فوراً.

2) للتركيب على ووردبريس كإضافة فوق ثيم حالي:
   - إضافات (Plugins) -> أضف جديد -> رفع إضافة
   - ارفع الملف الجاهز: 2-wordpress-plugin/fabrika-blast-wordpress-plugin.zip
   - استخدم قالب الصفحة "Fabrika Blast Full Platform" أو الكود المختصر [fabrika_blast_platform].

3) للتركيب على استضافة cPanel / Apache / Netlify / Vercel / Cloudflare Pages:
   - ارفع محتويات المجلد: 3-static-cpanel-netlify-vercel/

4) للتشغيل كخادم Node.js + Express مستقل (VPS / Cloud Run / Docker):
   - استخدم مجلد الكود المصدري الكامل: 4-nodejs-fullstack-source/
   - نفّذ: npm install && npm run build && npm start
`,
    { name: `${masterRoot}/README-ALL-PLATFORMS.txt` }
  );

  await archive.finalize();
}
