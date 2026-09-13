<?php
/**
 * Plugin Name:       NFC Porte-clés
 * Description:       Gestion des porte-clés NFC : chaque tag est encodé une seule fois avec une adresse unique (votresite.com/pc/CODE), puis les vendeuses choisissent le lien de destination depuis leur téléphone, protégé par un NIP de boutique. Modifiable en tout temps, compatible iPhone et Android.
 * Version:           1.0.0
 * Author:            NFC Porte-clés
 * License:           GPL-2.0-or-later
 * Text Domain:       nfc-porte-cles
 */

if (!defined('ABSPATH')) {
    exit;
}

define('NFC_PC_VERSION', '1.0.0');
define('NFC_PC_SLUG', 'pc'); // préfixe d'URL : votresite.com/pc/CODE

/* -------------------------------------------------------------------------
 * Base de données
 * ---------------------------------------------------------------------- */

function nfc_pc_table_name() {
    global $wpdb;
    return $wpdb->prefix . 'nfc_keychains';
}

function nfc_pc_activate() {
    global $wpdb;
    $table   = nfc_pc_table_name();
    $charset = $wpdb->get_charset_collate();

    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    dbDelta("CREATE TABLE {$table} (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        code VARCHAR(20) NOT NULL,
        destination TEXT NULL,
        client_label VARCHAR(190) NULL,
        scan_count INT UNSIGNED NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NULL,
        PRIMARY KEY  (id),
        UNIQUE KEY code (code)
    ) {$charset};");

    nfc_pc_register_rewrite();
    flush_rewrite_rules();
}
register_activation_hook(__FILE__, 'nfc_pc_activate');

function nfc_pc_deactivate() {
    flush_rewrite_rules();
}
register_deactivation_hook(__FILE__, 'nfc_pc_deactivate');

/* -------------------------------------------------------------------------
 * Réécriture d'URL : votresite.com/pc/CODE
 * ---------------------------------------------------------------------- */

function nfc_pc_register_rewrite() {
    add_rewrite_rule('^' . NFC_PC_SLUG . '/([A-Za-z0-9]{3,20})/?$', 'index.php?nfc_pc_code=$matches[1]', 'top');
}
add_action('init', 'nfc_pc_register_rewrite');

function nfc_pc_query_vars($vars) {
    $vars[] = 'nfc_pc_code';
    return $vars;
}
add_filter('query_vars', 'nfc_pc_query_vars');

function nfc_pc_public_url($code) {
    return home_url('/' . NFC_PC_SLUG . '/' . rawurlencode($code));
}

/* -------------------------------------------------------------------------
 * Helpers
 * ---------------------------------------------------------------------- */

function nfc_pc_get_by_code($code) {
    global $wpdb;
    $table = nfc_pc_table_name();
    return $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE code = %s", $code));
}

/** Alphabet sans caractères ambigus (pas de 0/O, 1/I/L). */
function nfc_pc_generate_code() {
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    $len      = strlen($alphabet);
    do {
        $code = '';
        for ($i = 0; $i < 6; $i++) {
            $code .= $alphabet[random_int(0, $len - 1)];
        }
    } while (nfc_pc_get_by_code($code));
    return $code;
}

function nfc_pc_pin_is_set() {
    return (bool) get_option('nfc_pc_pin_hash');
}

function nfc_pc_verify_pin($pin) {
    $hash = get_option('nfc_pc_pin_hash');
    return $hash && password_verify($pin, $hash);
}

/** Petite protection anti-essais de NIP : 10 tentatives par 10 minutes par adresse IP. */
function nfc_pc_too_many_attempts() {
    $ip  = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    $key = 'nfc_pc_tries_' . md5($ip);
    return (int) get_transient($key) >= 10;
}

function nfc_pc_record_attempt() {
    $ip    = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    $key   = 'nfc_pc_tries_' . md5($ip);
    $tries = (int) get_transient($key);
    set_transient($key, $tries + 1, 10 * MINUTE_IN_SECONDS);
}

/** Normalise et valide un lien de destination. Retourne l'URL propre ou false. */
function nfc_pc_clean_url($raw) {
    $raw = trim((string) $raw);
    if ($raw === '') {
        return false;
    }
    if (!preg_match('#^https?://#i', $raw)) {
        $raw = 'https://' . $raw;
    }
    if (!filter_var($raw, FILTER_VALIDATE_URL)) {
        return false;
    }
    $url = esc_url_raw($raw, array('http', 'https'));
    return $url ? $url : false;
}

/* -------------------------------------------------------------------------
 * Côté public : redirection ou page de configuration
 * ---------------------------------------------------------------------- */

function nfc_pc_template_redirect() {
    $code = get_query_var('nfc_pc_code');
    if (!$code) {
        return;
    }

    $row = nfc_pc_get_by_code($code);
    if (!$row) {
        nfc_pc_render_page(
            'Porte-clé inconnu',
            '<h1>🔑 Porte-clé inconnu</h1>
             <p>Ce code (<strong>' . esc_html($code) . '</strong>) n\'existe pas dans la boutique.</p>
             <p>Vérifiez que le tag a bien été encodé avec une adresse générée dans l\'admin WordPress.</p>'
        );
    }

    $wants_edit = isset($_GET['modifier']);

    // Formulaire soumis ?
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['nfc_pc_form'])) {
        nfc_pc_handle_configure($row);
        return; // nfc_pc_handle_configure termine toujours par exit
    }

    // Déjà configuré et on ne demande pas de modification : redirection.
    if (!empty($row->destination) && !$wants_edit) {
        global $wpdb;
        $table = nfc_pc_table_name();
        $wpdb->query($wpdb->prepare("UPDATE {$table} SET scan_count = scan_count + 1 WHERE id = %d", $row->id));
        wp_redirect(esc_url_raw($row->destination), 302);
        exit;
    }

    // Sinon : page de configuration.
    nfc_pc_render_configure_form($row);
}
add_action('template_redirect', 'nfc_pc_template_redirect');

function nfc_pc_handle_configure($row) {
    global $wpdb;
    $table = nfc_pc_table_name();

    if (!isset($_POST['_wpnonce']) || !wp_verify_nonce(sanitize_key($_POST['_wpnonce']), 'nfc_pc_configure_' . $row->code)) {
        nfc_pc_render_configure_form($row, 'La page a expiré. Réessayez.');
    }

    if (!nfc_pc_pin_is_set()) {
        nfc_pc_render_configure_form($row, 'Aucun NIP de boutique n\'est défini. Le propriétaire doit d\'abord en créer un dans WordPress → Porte-clés NFC → Réglages.');
    }

    if (nfc_pc_too_many_attempts()) {
        nfc_pc_render_configure_form($row, 'Trop de tentatives. Attendez 10 minutes puis réessayez.');
    }

    $pin = isset($_POST['nfc_pin']) ? sanitize_text_field(wp_unslash($_POST['nfc_pin'])) : '';
    if (!nfc_pc_verify_pin($pin)) {
        nfc_pc_record_attempt();
        nfc_pc_render_configure_form($row, 'NIP incorrect.');
    }

    $url = nfc_pc_clean_url(isset($_POST['nfc_url']) ? wp_unslash($_POST['nfc_url']) : '');
    if (!$url) {
        nfc_pc_render_configure_form($row, 'Le lien entré n\'est pas valide. Exemple : https://instagram.com/nomduclient');
    }

    $client = isset($_POST['nfc_client']) ? sanitize_text_field(wp_unslash($_POST['nfc_client'])) : '';
    $client = mb_substr($client, 0, 190);

    $wpdb->update(
        $table,
        array(
            'destination'  => $url,
            'client_label' => $client,
            'updated_at'   => current_time('mysql'),
        ),
        array('id' => $row->id),
        array('%s', '%s', '%s'),
        array('%d')
    );

    nfc_pc_render_page(
        'Porte-clé configuré',
        '<div class="ok-badge">✓</div>
         <h1>C\'est fait !</h1>
         <p>Le porte-clé <strong>' . esc_html($row->code) . '</strong> pointe maintenant vers :</p>
         <p class="dest"><a href="' . esc_url($url) . '">' . esc_html($url) . '</a></p>' .
         ($client !== '' ? '<p class="muted">Client : ' . esc_html($client) . '</p>' : '') .
        '<a class="btn" href="' . esc_url(nfc_pc_public_url($row->code)) . '">🔗 Tester le porte-clé</a>
         <p class="muted small">Pour changer le lien plus tard : rescannez le porte-clé et ajoutez <code>?modifier</code> à la fin de l\'adresse, ou passez par l\'admin WordPress.</p>'
    );
}

function nfc_pc_render_configure_form($row, $error = '') {
    $action     = nfc_pc_public_url($row->code) . (isset($_GET['modifier']) ? '?modifier' : '');
    $has_dest   = !empty($row->destination);
    $client_val = isset($_POST['nfc_client']) ? sanitize_text_field(wp_unslash($_POST['nfc_client'])) : (string) $row->client_label;
    $url_val    = isset($_POST['nfc_url']) ? sanitize_text_field(wp_unslash($_POST['nfc_url'])) : (string) $row->destination;

    $html  = '<h1>🔑 ' . ($has_dest ? 'Modifier ce porte-clé' : 'Configurer ce porte-clé') . '</h1>';
    $html .= '<p class="muted">Code : <strong>' . esc_html($row->code) . '</strong></p>';

    if ($error !== '') {
        $html .= '<div class="error">' . esc_html($error) . '</div>';
    }

    if (!nfc_pc_pin_is_set()) {
        $html .= '<div class="error">Aucun NIP de boutique n\'est défini. Le propriétaire doit d\'abord en créer un dans WordPress → Porte-clés NFC → Réglages.</div>';
    }

    $html .= '<form method="post" action="' . esc_url($action) . '">'
           . wp_nonce_field('nfc_pc_configure_' . $row->code, '_wpnonce', true, false)
           . '<input type="hidden" name="nfc_pc_form" value="1">'
           . '<label for="nfc_client">Nom du client <span class="muted">(optionnel)</span></label>'
           . '<input type="text" id="nfc_client" name="nfc_client" value="' . esc_attr($client_val) . '" placeholder="Ex. : Marie Tremblay" autocomplete="off">'
           . '<label for="nfc_url">Lien de destination</label>'
           . '<input type="text" id="nfc_url" name="nfc_url" value="' . esc_attr($url_val) . '" placeholder="Ex. : instagram.com/nomduclient" autocomplete="off" inputmode="url" autocapitalize="none" required>'
           . '<label for="nfc_pin">NIP de la boutique</label>'
           . '<input type="password" id="nfc_pin" name="nfc_pin" placeholder="••••" autocomplete="off" inputmode="numeric" required>'
           . '<button type="submit" class="btn">Enregistrer</button>'
           . '</form>';

    nfc_pc_render_page($has_dest ? 'Modifier le porte-clé' : 'Configurer le porte-clé', $html);
}

/** Page HTML autonome, mobile d'abord. Termine par exit. */
function nfc_pc_render_page($title, $body_html) {
    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=utf-8');
    ?>
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title><?php echo esc_html($title); ?></title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 24px 16px; min-height: 100vh;
    display: flex; align-items: flex-start; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #f4f1ea; color: #1f2a2e;
  }
  .card {
    width: 100%; max-width: 420px; background: #fff; border-radius: 16px;
    padding: 28px 22px; margin-top: 4vh;
    box-shadow: 0 4px 24px rgba(31, 42, 46, 0.10);
  }
  h1 { font-size: 1.4rem; margin: 0 0 12px; }
  p { line-height: 1.5; }
  label { display: block; font-weight: 600; margin: 16px 0 6px; font-size: 0.95rem; }
  input[type="text"], input[type="password"] {
    width: 100%; padding: 13px 14px; font-size: 1.05rem;
    border: 1.5px solid #c9c3b6; border-radius: 10px; background: #fbfaf7;
  }
  input:focus { outline: 2px solid #2a6f6f; border-color: #2a6f6f; }
  .btn {
    display: block; width: 100%; margin-top: 22px; padding: 14px;
    font-size: 1.05rem; font-weight: 700; text-align: center; text-decoration: none;
    color: #fff; background: #2a6f6f; border: 0; border-radius: 10px; cursor: pointer;
  }
  .btn:active { background: #1f5555; }
  .error {
    background: #fdecec; color: #a02020; border: 1px solid #f2c4c4;
    border-radius: 10px; padding: 12px 14px; margin: 12px 0; font-size: 0.95rem;
  }
  .ok-badge {
    width: 56px; height: 56px; border-radius: 50%; background: #2a6f6f; color: #fff;
    font-size: 2rem; line-height: 56px; text-align: center; margin-bottom: 8px;
  }
  .dest { word-break: break-all; font-weight: 600; }
  .dest a { color: #2a6f6f; }
  .muted { color: #6b7473; }
  .small { font-size: 0.85rem; }
  code { background: #efece4; padding: 1px 5px; border-radius: 4px; }
</style>
</head>
<body>
  <div class="card"><?php echo $body_html; // phpcs:ignore WordPress.Security.EscapeOutput -- HTML construit et échappé en amont ?></div>
</body>
</html>
    <?php
    exit;
}

/* -------------------------------------------------------------------------
 * Administration WordPress
 * ---------------------------------------------------------------------- */

function nfc_pc_admin_menu() {
    add_menu_page('Porte-clés NFC', 'Porte-clés NFC', 'manage_options', 'nfc-pc', 'nfc_pc_admin_list_page', 'dashicons-admin-links', 58);
    add_submenu_page('nfc-pc', 'Porte-clés', 'Tous les porte-clés', 'manage_options', 'nfc-pc', 'nfc_pc_admin_list_page');
    add_submenu_page('nfc-pc', 'Réglages', 'Réglages', 'manage_options', 'nfc-pc-reglages', 'nfc_pc_admin_settings_page');
    add_submenu_page('nfc-pc', 'Aide — encoder les tags', 'Aide (encoder les tags)', 'manage_options', 'nfc-pc-aide', 'nfc_pc_admin_help_page');
}
add_action('admin_menu', 'nfc_pc_admin_menu');

/** Liste + génération + modification + suppression. */
function nfc_pc_admin_list_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    global $wpdb;
    $table  = nfc_pc_table_name();
    $notice = '';
    $new_codes = array();

    // Générer des codes.
    if (isset($_POST['nfc_pc_generate']) && check_admin_referer('nfc_pc_generate')) {
        $count = max(1, min(200, (int) ($_POST['nfc_pc_count'] ?? 1)));
        for ($i = 0; $i < $count; $i++) {
            $code = nfc_pc_generate_code();
            $wpdb->insert($table, array(
                'code'       => $code,
                'created_at' => current_time('mysql'),
            ), array('%s', '%s'));
            $new_codes[] = $code;
        }
        $notice = sprintf('%d nouveau(x) code(s) généré(s). Encodez chaque tag avec son adresse ci-dessous (une seule fois par tag).', $count);
    }

    // Modifier une destination depuis l'admin.
    if (isset($_POST['nfc_pc_admin_edit']) && check_admin_referer('nfc_pc_admin_edit')) {
        $id  = (int) ($_POST['nfc_pc_id'] ?? 0);
        $url_raw = trim((string) wp_unslash($_POST['nfc_pc_dest'] ?? ''));
        $url = $url_raw === '' ? '' : nfc_pc_clean_url($url_raw);
        if ($url_raw !== '' && $url === false) {
            $notice = 'Lien invalide, rien n\'a été modifié.';
        } else {
            $wpdb->update($table, array(
                'destination'  => $url === '' ? null : $url,
                'client_label' => mb_substr(sanitize_text_field(wp_unslash($_POST['nfc_pc_client'] ?? '')), 0, 190),
                'updated_at'   => current_time('mysql'),
            ), array('id' => $id));
            $notice = 'Porte-clé mis à jour.';
        }
    }

    // Supprimer.
    if (isset($_GET['nfc_pc_delete']) && check_admin_referer('nfc_pc_delete_' . (int) $_GET['nfc_pc_delete'])) {
        $wpdb->delete($table, array('id' => (int) $_GET['nfc_pc_delete']), array('%d'));
        $notice = 'Porte-clé supprimé.';
    }

    $rows    = $wpdb->get_results("SELECT * FROM {$table} ORDER BY id DESC LIMIT 500");
    $edit_id = isset($_GET['nfc_pc_edit']) ? (int) $_GET['nfc_pc_edit'] : 0;
    $export_url = wp_nonce_url(admin_url('admin-post.php?action=nfc_pc_export'), 'nfc_pc_export');
    ?>
    <div class="wrap">
      <h1>Porte-clés NFC</h1>

      <?php if ($notice) : ?>
        <div class="notice notice-success"><p><?php echo esc_html($notice); ?></p></div>
      <?php endif; ?>

      <?php if (!nfc_pc_pin_is_set()) : ?>
        <div class="notice notice-warning"><p>
          ⚠️ Aucun NIP de boutique n'est défini : vos vendeuses ne peuvent pas encore configurer de porte-clés.
          <a href="<?php echo esc_url(admin_url('admin.php?page=nfc-pc-reglages')); ?>">Définir le NIP maintenant →</a>
        </p></div>
      <?php endif; ?>

      <div class="card" style="max-width: 640px; padding: 16px 20px; margin-bottom: 16px;">
        <h2 style="margin-top:0;">Générer de nouveaux codes</h2>
        <p>Chaque code correspond à un porte-clé. Vous encoderez l'adresse dans le tag <strong>une seule fois</strong>
           (voir l'onglet <a href="<?php echo esc_url(admin_url('admin.php?page=nfc-pc-aide')); ?>">Aide</a>).</p>
        <form method="post">
          <?php wp_nonce_field('nfc_pc_generate'); ?>
          <input type="hidden" name="nfc_pc_generate" value="1">
          <label>Nombre de codes :
            <input type="number" name="nfc_pc_count" value="10" min="1" max="200" style="width:80px;">
          </label>
          <button class="button button-primary">Générer</button>
          <a class="button" href="<?php echo esc_url($export_url); ?>">Exporter tout en CSV</a>
        </form>
      </div>

      <?php if ($new_codes) : ?>
        <div class="card" style="max-width: 640px; padding: 16px 20px; margin-bottom: 16px;">
          <h2 style="margin-top:0;">Adresses à encoder dans les tags</h2>
          <p>Copiez-collez chaque adresse dans l'app NFC Tools (une adresse = un tag) :</p>
          <textarea readonly style="width:100%; height:120px; font-family:monospace;"><?php
            foreach ($new_codes as $c) {
                echo esc_textarea(nfc_pc_public_url($c) . "\n");
            }
          ?></textarea>
        </div>
      <?php endif; ?>

      <table class="widefat striped">
        <thead>
          <tr>
            <th>Code</th><th>Adresse du tag</th><th>Client</th><th>Destination</th>
            <th>Scans</th><th>Modifié le</th><th>Actions</th>
          </tr>
        </thead>
        <tbody>
        <?php if (!$rows) : ?>
          <tr><td colspan="7">Aucun porte-clé pour l'instant. Générez vos premiers codes ci-dessus.</td></tr>
        <?php endif; ?>
        <?php foreach ($rows as $r) : ?>
          <?php $url = nfc_pc_public_url($r->code); ?>
          <?php if ($edit_id === (int) $r->id) : ?>
            <tr style="background:#fffbe6;">
              <td><strong><?php echo esc_html($r->code); ?></strong></td>
              <td colspan="5">
                <form method="post" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <?php wp_nonce_field('nfc_pc_admin_edit'); ?>
                  <input type="hidden" name="nfc_pc_admin_edit" value="1">
                  <input type="hidden" name="nfc_pc_id" value="<?php echo (int) $r->id; ?>">
                  <input type="text" name="nfc_pc_client" value="<?php echo esc_attr((string) $r->client_label); ?>" placeholder="Nom du client">
                  <input type="text" name="nfc_pc_dest" value="<?php echo esc_attr((string) $r->destination); ?>" placeholder="https://…" style="min-width:260px;">
                  <button class="button button-primary">Enregistrer</button>
                  <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=nfc-pc')); ?>">Annuler</a>
                </form>
              </td>
              <td></td>
            </tr>
          <?php else : ?>
            <tr>
              <td><strong><?php echo esc_html($r->code); ?></strong></td>
              <td><a href="<?php echo esc_url($url); ?>" target="_blank" rel="noopener"><?php echo esc_html($url); ?></a></td>
              <td><?php echo esc_html((string) $r->client_label); ?></td>
              <td style="max-width:260px; overflow-wrap:anywhere;">
                <?php echo $r->destination ? '<a href="' . esc_url($r->destination) . '" target="_blank" rel="noopener">' . esc_html($r->destination) . '</a>' : '<em>— non configuré —</em>'; ?>
              </td>
              <td><?php echo (int) $r->scan_count; ?></td>
              <td><?php echo esc_html($r->updated_at ? mysql2date('Y-m-d H:i', $r->updated_at) : '—'); ?></td>
              <td>
                <a class="button button-small" href="<?php echo esc_url(admin_url('admin.php?page=nfc-pc&nfc_pc_edit=' . (int) $r->id)); ?>">Modifier</a>
                <a class="button button-small" style="color:#a02020;"
                   href="<?php echo esc_url(wp_nonce_url(admin_url('admin.php?page=nfc-pc&nfc_pc_delete=' . (int) $r->id), 'nfc_pc_delete_' . (int) $r->id)); ?>"
                   onclick="return confirm('Supprimer ce porte-clé ? Le tag physique cessera de rediriger.');">Supprimer</a>
              </td>
            </tr>
          <?php endif; ?>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>
    <?php
}

/** Réglages : NIP de boutique. */
function nfc_pc_admin_settings_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $notice = '';
    if (isset($_POST['nfc_pc_save_pin']) && check_admin_referer('nfc_pc_save_pin')) {
        $pin = sanitize_text_field(wp_unslash($_POST['nfc_pc_pin'] ?? ''));
        if (strlen($pin) < 4) {
            $notice = 'Le NIP doit contenir au moins 4 caractères.';
        } else {
            update_option('nfc_pc_pin_hash', password_hash($pin, PASSWORD_DEFAULT), false);
            $notice = 'NIP enregistré. Communiquez-le à vos vendeuses.';
        }
    }
    ?>
    <div class="wrap">
      <h1>Réglages — Porte-clés NFC</h1>
      <?php if ($notice) : ?>
        <div class="notice notice-info"><p><?php echo esc_html($notice); ?></p></div>
      <?php endif; ?>
      <div class="card" style="max-width:640px; padding:16px 20px;">
        <h2 style="margin-top:0;">NIP de la boutique</h2>
        <p>Ce code secret est demandé sur la page de configuration quand une vendeuse scanne un porte-clé.
           C'est lui qui empêche les clients de modifier les liens.
           <?php echo nfc_pc_pin_is_set() ? '<strong>Un NIP est actuellement défini.</strong>' : '<strong style="color:#a02020;">Aucun NIP défini pour l\'instant.</strong>'; ?></p>
        <form method="post">
          <?php wp_nonce_field('nfc_pc_save_pin'); ?>
          <input type="hidden" name="nfc_pc_save_pin" value="1">
          <label>Nouveau NIP (4 caractères ou plus) :
            <input type="text" name="nfc_pc_pin" autocomplete="off" placeholder="Ex. : 4821">
          </label>
          <p><button class="button button-primary">Enregistrer le NIP</button></p>
        </form>
      </div>
    </div>
    <?php
}

/** Aide : comment encoder physiquement les tags (une seule fois). */
function nfc_pc_admin_help_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    ?>
    <div class="wrap">
      <h1>Aide — encoder les tags NFC</h1>
      <div class="card" style="max-width:760px; padding:16px 24px; line-height:1.6;">
        <h2>Le principe</h2>
        <p>Chaque tag est encodé <strong>une seule fois</strong>, à la fabrication du porte-clé, avec son adresse unique
           (ex. <code><?php echo esc_html(nfc_pc_public_url('A1B2C3')); ?></code>).
           Ensuite, <strong>plus personne n'a besoin de réécrire le tag</strong> : c'est le site qui décide de la destination.
           Vos vendeuses scannent simplement le porte-clé avec leur téléphone (iPhone ou Android), entrent le NIP de la boutique
           et le lien du client — terminé.</p>

        <h2>Encoder un tag (une fois, ~20 secondes par tag)</h2>
        <ol>
          <li>Installez l'app gratuite <strong>NFC Tools</strong> (App Store ou Google Play).</li>
          <li>Dans WordPress → Porte-clés NFC, cliquez <strong>Générer</strong> : vous obtenez la liste des adresses.</li>
          <li>Dans NFC Tools : onglet <strong>Écrire</strong> → <strong>Ajouter un enregistrement</strong> → <strong>URL/URI</strong> → collez une adresse.</li>
          <li>Touchez <strong>Écrire</strong>, puis approchez le porte-clé du haut du téléphone (au dos, près de la caméra sur iPhone).</li>
          <li>Répétez avec l'adresse suivante pour le tag suivant. Notez au besoin quel code va sur quel porte-clé (le code est dans l'adresse).</li>
        </ol>

        <h2>Conseil : verrouiller les tags</h2>
        <p>Une fois le tag testé, vous pouvez le <strong>verrouiller</strong> dans NFC Tools (Autres → Verrouiller le tag).
           Personne ne pourra alors réécrire le tag physique — mais vous pourrez toujours changer la destination depuis le site,
           puisque la redirection est gérée par WordPress. Attention : le verrouillage est définitif.</p>

        <h2>Au quotidien, pour une vendeuse</h2>
        <ol>
          <li>Scanner le porte-clé avec le téléphone (sur iPhone : simplement l'approcher du haut de l'appareil, une notification apparaît).</li>
          <li>La page « Configurer ce porte-clé » s'ouvre (si le porte-clé n'a pas encore de lien).</li>
          <li>Entrer le nom du client (optionnel), le lien voulu, et le NIP de la boutique → <strong>Enregistrer</strong>.</li>
          <li>Pour <strong>modifier</strong> un porte-clé déjà configuré : ouvrir son adresse et ajouter <code>?modifier</code> à la fin
              (ex. <code><?php echo esc_html(nfc_pc_public_url('A1B2C3')); ?>?modifier</code>), ou passer par cette page d'admin.</li>
        </ol>

        <h2>Quels tags acheter ?</h2>
        <p>Les tags <strong>NTAG213</strong> (les plus courants et les moins chers) suffisent largement :
           l'adresse encodée fait moins de 50 caractères. NTAG215/216 fonctionnent aussi.</p>
      </div>
    </div>
    <?php
}

/* -------------------------------------------------------------------------
 * Export CSV
 * ---------------------------------------------------------------------- */

function nfc_pc_export_csv() {
    if (!current_user_can('manage_options') || !check_admin_referer('nfc_pc_export')) {
        wp_die('Accès refusé.');
    }
    global $wpdb;
    $table = nfc_pc_table_name();
    $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY id ASC");

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename=porte-cles-nfc.csv');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // BOM pour Excel
    fputcsv($out, array('code', 'adresse_tag', 'client', 'destination', 'scans', 'cree_le', 'modifie_le'), ';', '"', '');
    foreach ($rows as $r) {
        fputcsv($out, array(
            $r->code,
            nfc_pc_public_url($r->code),
            (string) $r->client_label,
            (string) $r->destination,
            (int) $r->scan_count,
            $r->created_at,
            (string) $r->updated_at,
        ), ';', '"', '');
    }
    fclose($out);
    exit;
}
add_action('admin_post_nfc_pc_export', 'nfc_pc_export_csv');
