<?php
/**
 * Nettoyage lors de la suppression de l'extension NFC Porte-clés.
 */

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

global $wpdb;
$wpdb->query('DROP TABLE IF EXISTS ' . $wpdb->prefix . 'nfc_keychains'); // phpcs:ignore
delete_option('nfc_pc_pin_hash');
