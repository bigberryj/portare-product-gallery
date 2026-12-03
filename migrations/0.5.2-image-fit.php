<?php
/** Explicit, reversible staging-only Chair Dolly exception. No automatic migration. */
if (!defined('WP_CLI') || !WP_CLI) { exit; }
if (home_url() !== 'https://portare.up.railway.app' || wp_get_environment_type() !== 'staging') {
    WP_CLI::error('This exception migration is restricted to Portare staging.');
}
$direction = $args[0] ?? '';
if (!in_array($direction, array('up', 'down'), true)) { WP_CLI::error('Use up or down.'); }
$product = wc_get_product(15600);
if (!$product || (int) $product->get_image_id() !== 15625) { WP_CLI::error('Chair Dolly image changed; review before migrating.'); }
$before = get_post_meta(15600, '_ppg_slides', true);
if (!is_array($before)) { WP_CLI::error('Expected existing Chair Dolly slide rows.'); }
$after = $before;
$matches = 0;
foreach ($after as &$row) {
    if (!is_array($row) || (int) ($row['id'] ?? 0) !== 15625) { continue; }
    $matches++;
    if ($direction === 'up') {
        if (isset($row['fit']) && $row['fit'] !== 'contain') { WP_CLI::error('Fit was explicitly changed; refusing to overwrite.'); }
        $row['fit'] = 'contain';
    } else {
        if (isset($row['fit']) && $row['fit'] !== 'contain') { WP_CLI::error('Fit was explicitly changed; refusing rollback.'); }
        unset($row['fit']);
    }
}
unset($row);
if ($matches !== 1) { WP_CLI::error('Expected exactly one Chair Dolly image row.'); }
if ($after !== $before) {
    update_post_meta(15600, '_ppg_slides', wp_slash($after), $before);
}
if (get_post_meta(15600, '_ppg_slides', true) !== $after) { WP_CLI::error('Readback differed; possible concurrent edit.'); }
WP_CLI::success($direction === 'up' ? 'Chair Dolly fit whole image selected.' : 'Chair Dolly explicit fit removed; legacy fill is the default.');
