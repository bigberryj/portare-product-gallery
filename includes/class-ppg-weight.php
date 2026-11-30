<?php
/**
 * Per-product weight grid.
 *
 * Renders a compact table of weights (for example total shipping weight per
 * wood option) inside the gallery copy column, and exposes the same table as
 * a shortcode for manual placement anywhere else.
 *
 * Storage is the isolated `_ppg_weight` product meta key. Only a normal,
 * product-scoped, nonce-checked product Update writes it. Values are plain
 * text; the plugin never derives, calculates or publishes weights itself.
 */
defined('ABSPATH') || exit;

class PPG_Weight {
    const META_KEY = '_ppg_weight';
    const MAX_COLUMNS = 12;
    const MAX_ROWS = 20;
    const MAX_LABEL = 40;
    const MAX_CORNER = 80;

    public static function init() {
        // Priority 30 keeps this save after the gallery and setup writes.
        add_action('woocommerce_process_product_meta', array(__CLASS__, 'save'), 30);
        add_action('admin_enqueue_scripts', array(__CLASS__, 'assets'));
        add_action('wp_enqueue_scripts', array(__CLASS__, 'front_assets'));
        add_shortcode('portare_weight_grid', array(__CLASS__, 'shortcode'));
    }

    /* ---------------------------------------------------------------- read */

    /** Storage defaults: no grid, no corner label, no columns, no rows. */
    public static function defaults() {
        return array(
            'enabled' => 0,
            'corner' => '',
            'columns' => array(),
            'rows' => array(),
        );
    }

    /** Normalized weight grid for a product. */
    public static function config($id) {
        $id = self::positive_id($id);
        if (!$id) { return self::defaults(); }
        return self::sanitize(get_post_meta($id, self::META_KEY, true));
    }

    /**
     * Normalize submitted or stored values.
     *
     * Column headings and cell values are plain text with a hard length
     * bound. A column whose heading is empty is dropped together with its
     * own cell in every row, so values never shift under a heading.
     */
    public static function sanitize($raw) {
        $raw = is_array($raw) ? $raw : array();
        $out = self::defaults();
        if (array_key_exists('enabled', $raw)) { $out['enabled'] = self::flag($raw['enabled']); }
        $out['corner'] = self::text($raw['corner'] ?? '', self::MAX_CORNER);

        $raw_columns = self::list_of($raw['columns'] ?? null);
        $columns = array();
        $kept = array();
        foreach (array_slice($raw_columns, 0, self::MAX_COLUMNS) as $index => $column) {
            $label = self::text($column, self::MAX_LABEL);
            if ($label === '') { continue; }
            $kept[] = $index;
            $columns[] = $label;
        }
        $out['columns'] = $columns;

        $raw_rows = self::list_of($raw['rows'] ?? null);
        $rows = array();
        foreach (array_slice($raw_rows, 0, self::MAX_ROWS) as $row) {
            if (!is_array($row)) { continue; }
            $label = self::text($row['label'] ?? '', self::MAX_LABEL);
            $raw_cells = self::list_of($row['cells'] ?? null);
            $cells = array();
            foreach ($kept as $index) {
                $cells[] = self::text($raw_cells[$index] ?? '', self::MAX_LABEL);
            }
            if ($label === '' && implode('', $cells) === '') { continue; }
            $rows[] = array('label' => $label, 'cells' => $cells);
        }
        $out['rows'] = $rows;
        return $out;
    }

    /* -------------------------------------------------------------- render */

    /**
     * Public weight grid markup for a product.
     *
     * Returns an empty string when the grid is disabled, when the product is
     * not publicly viewable, or when there is nothing to show.
     */
    public static function render($id) {
        $id = self::positive_id($id);
        if (!$id || !self::is_public_product($id)) { return ''; }
        $config = self::config($id);
        if (!$config['enabled'] || !$config['columns'] || !$config['rows']) { return ''; }
        $columns = $config['columns'];
        $rows = $config['rows'];
        $count = count($columns);

        self::register_assets();
        wp_enqueue_style('ppg-weight-grid');

        ob_start(); ?>
<div class="ppg-weight">
 <div class="ppg-weight__scroll">
  <table class="ppg-weight__table">
   <caption class="ppg-weight__caption"><?php echo esc_html('Weight grid'); ?></caption>
   <colgroup><col class="ppg-weight__label-col" /><col span="<?php echo esc_attr((string) $count); ?>" /></colgroup>
   <thead>
    <tr>
     <th class="ppg-weight__corner" scope="col"><?php echo esc_html($config['corner']); ?></th>
     <?php foreach ($columns as $column) { ?><th scope="col"><?php echo esc_html($column); ?></th><?php } ?>
    </tr>
   </thead>
   <tbody>
    <?php foreach ($rows as $row) { ?>
    <tr>
     <th scope="row"><?php echo esc_html($row['label']); ?></th>
     <?php foreach ($row['cells'] as $cell) { ?><td><?php echo esc_html($cell); ?></td><?php } ?>
    </tr>
    <?php } ?>
   </tbody>
  </table>
 </div>
</div>
<?php return ob_get_clean();
    }

    /** Manual placement shortcode. */
    public static function shortcode($atts = array()) {
        $atts = is_array($atts) ? $atts : array();
        $id = array_key_exists('product_id', $atts) ? self::positive_id($atts['product_id']) : (int) get_queried_object_id();
        return self::render($id);
    }

    /* ---------------------------------------------------------------- admin */

    /**
     * Product editor controls for the weight grid.
     *
     * Every control is a plain input or a non-submitting button; the values
     * are stored by the normal product Update submission.
     */
    public static function panel($id) {
        $id = self::positive_id($id);
        if (!$id) { return; }
        $config = self::config($id);
        $columns = $config['columns'];
        $rows = $config['rows'];
        $option_groups = self::option_labels($id);
        ?>
 <div class="ppg-weight-admin" data-ppg-weight-admin>
  <h3 class="ppg-weight-admin__title">Weight grid</h3>
  <p class="description ppg-weight-admin__intro">Show a table of weights for this product in the gallery text column, under the quote button. Use <strong>Add columns from product options</strong> to start from the product's own wood or finish choices, then type each weight. The table fits the text column, so use short headings and values. Leave the grid off to hide it.</p>
  <?php wp_nonce_field('ppg_weight_save_' . $id, 'ppg_weight_nonce'); ?>
  <input type="hidden" name="ppg_weight_present" value="1">
  <p class="form-field"><label for="ppg_weight_enabled"><?php echo esc_html('Show the weight grid on this product'); ?></label><input type="hidden" name="ppg_weight[enabled]" value="0"><input type="checkbox" id="ppg_weight_enabled" name="ppg_weight[enabled]" value="1" <?php echo checked($config['enabled'], 1, false); ?>></p>
  <p class="form-field"><label for="ppg_weight_corner"><?php echo esc_html('Corner label'); ?></label><input type="text" id="ppg_weight_corner" name="ppg_weight[corner]" value="<?php echo esc_attr($config['corner']); ?>" maxlength="<?php echo esc_attr((string) self::MAX_CORNER); ?>" placeholder="<?php echo esc_attr('30&quot; x 72&quot; x 36&quot;'); ?>"><span class="description"><?php echo esc_html('Shown in the top-left cell, above the row labels. For example the product size. Leave blank for an empty corner cell.'); ?></span></p>
  <div class="ppg-weight-admin__columns">
   <p class="ppg-weight-admin__label"><?php echo esc_html('Column headings'); ?></p>
   <ol class="ppg-weight-admin__column-list">
    <?php foreach ($columns as $index => $column) { ?>
    <li class="ppg-weight-admin__column">
     <input type="text" name="ppg_weight[columns][<?php echo esc_attr((string) $index); ?>]" value="<?php echo esc_attr($column); ?>" maxlength="<?php echo esc_attr((string) self::MAX_LABEL); ?>">
     <button type="button" class="button-link ppg-weight-admin__remove-column"><?php echo esc_html('Remove'); ?></button>
    </li>
    <?php } ?>
   </ol>
   <p class="ppg-weight-admin__actions">
    <button type="button" class="button ppg-weight-admin__add-column"><?php echo esc_html('Add column'); ?></button>
    <?php if ($option_groups) { ?>
    <select class="ppg-weight-admin__option-group" aria-label="<?php echo esc_attr('Product option set'); ?>">
     <option value=""><?php echo esc_html('Choose an option set…'); ?></option>
     <?php foreach ($option_groups as $group_label => $group_options) { ?>
     <option value="<?php echo esc_attr((string) $group_label); ?>"><?php echo esc_html($group_label . ' (' . count($group_options) . ')'); ?></option>
     <?php } ?>
    </select>
    <button type="button" class="button ppg-weight-admin__seed-columns"><?php echo esc_html('Add columns from product options'); ?></button>
    <?php } ?>
   </p>
  </div>
  <div class="ppg-weight-admin__rows">
   <p class="ppg-weight-admin__label"><?php echo esc_html('Rows'); ?></p>
   <ol class="ppg-weight-admin__row-list">
    <?php foreach ($rows as $index => $row) { ?>
    <li class="ppg-weight-admin__row">
     <input type="text" class="ppg-weight-admin__row-label" name="ppg_weight[rows][<?php echo esc_attr((string) $index); ?>][label]" value="<?php echo esc_attr($row['label']); ?>" maxlength="<?php echo esc_attr((string) self::MAX_LABEL); ?>" placeholder="<?php echo esc_html('Row label'); ?>">
     <?php foreach ($row['cells'] as $cell_index => $cell) { ?>
     <input type="text" class="ppg-weight-admin__cell" name="ppg_weight[rows][<?php echo esc_attr((string) $index); ?>][cells][<?php echo esc_attr((string) $cell_index); ?>]" value="<?php echo esc_attr($cell); ?>" maxlength="<?php echo esc_attr((string) self::MAX_LABEL); ?>" placeholder="<?php echo esc_html('Value'); ?>">
     <?php } ?>
     <button type="button" class="button-link ppg-weight-admin__remove-row"><?php echo esc_html('Remove'); ?></button>
    </li>
    <?php } ?>
   </ol>
   <p class="ppg-weight-admin__actions"><button type="button" class="button ppg-weight-admin__add-row"><?php echo esc_html('Add row'); ?></button></p>
  </div>
  <script type="application/json" class="ppg-weight-admin__data"><?php echo wp_json_encode(array(
      'columns' => $columns,
      'rows' => $rows,
      'options' => self::option_labels($id),
  ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
 </div>
<?php
    }

    /**
     * Product attribute option names, offered as column-heading suggestions.
     *
     * WooCommerce's own `get_options()` returns term IDs for a taxonomy
     * attribute, so the names are resolved from the product's terms while
     * keeping the product's own option order. Custom (non-taxonomy)
     * attributes already carry their option names.
     */
    public static function option_labels($id) {
        $labels = array();
        $product = function_exists('wc_get_product') ? wc_get_product($id) : false;
        if (!$product || !is_callable(array($product, 'get_attributes'))) { return $labels; }
        foreach ($product->get_attributes() as $key => $attribute) {
            if (!is_object($attribute)) { continue; }
            $name = is_callable(array($attribute, 'get_name')) ? $attribute->get_name() : (string) $key;
            $taxonomy = is_callable(array($attribute, 'get_taxonomy')) ? $attribute->get_taxonomy() : '';
            $is_taxonomy = is_callable(array($attribute, 'is_taxonomy')) ? (bool) $attribute->is_taxonomy() : (bool) $taxonomy;
            $raw = is_callable(array($attribute, 'get_options')) ? (array) $attribute->get_options() : array();

            $options = array();
            if ($is_taxonomy && function_exists('wc_get_product_terms')) {
                $terms = wc_get_product_terms($id, $taxonomy ? $taxonomy : $name, array('fields' => 'all'));
                $by_id = array();
                if (is_array($terms)) {
                    foreach ($terms as $term) {
                        if (is_object($term) && isset($term->term_id) && isset($term->name)) {
                            $by_id[(int) $term->term_id] = (string) $term->name;
                        }
                    }
                }
                // Keep the product's own option order; fall back to the term
                // list when a product carries options WooCommerce cannot map.
                foreach ($raw as $option) {
                    if (is_numeric($option) && isset($by_id[(int) $option])) {
                        $options[] = $by_id[(int) $option];
                    }
                }
                if (!$options) {
                    foreach ($by_id as $term_name) { $options[] = $term_name; }
                }
            } else {
                foreach ($raw as $option) {
                    if (is_object($option) && is_callable(array($option, 'get_name'))) {
                        $options[] = (string) $option->get_name();
                    } elseif (is_string($option) && $option !== '') {
                        $options[] = $option;
                    }
                }
            }
            if (!$options) { continue; }
            $label = function_exists('wc_attribute_label') ? wc_attribute_label($key) : (string) $key;
            $labels[$label] = $options;
        }
        return $labels;
    }

    /**
     * Store the grid on a normal product Update.
     *
     * Requires a product-scoped nonce, the product type, `edit_post` on the
     * product, and rejects autosaves and revisions.
     */
    public static function save($id) {
        $id = self::positive_id($id);
        if (!$id) { return; }
        if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) { return; }
        if (wp_is_post_revision($id) || wp_is_post_autosave($id) || get_post_type($id) !== 'product' || !current_user_can('edit_post', $id)) { return; }
        if (!isset($_POST['ppg_weight_present'], $_POST['ppg_weight_nonce'])) { return; }
        if (!is_string($_POST['ppg_weight_nonce']) || !wp_verify_nonce(wp_unslash($_POST['ppg_weight_nonce']), 'ppg_weight_save_' . $id)) { return; }
        $raw = isset($_POST['ppg_weight']) && is_array($_POST['ppg_weight']) ? wp_unslash($_POST['ppg_weight']) : array();
        update_post_meta($id, self::META_KEY, self::sanitize($raw));
    }

    /* --------------------------------------------------------------- assets */

    /** Front-end stylesheet for the weight grid. */
    public static function register_assets() {
        wp_register_style('ppg-weight-grid', plugins_url('assets/weight-grid.css', PPG_PLUGIN_FILE), array(), PPG_VERSION);
    }

    /**
     * Load the grid stylesheet in the head for product pages that show a grid.
     *
     * The gallery can render after wp_head through a shortcode or Brizy
     * module, so the stylesheet is registered early to avoid a flash of
     * unstyled table. Only pages that actually show a grid load it.
     */
    public static function front_assets() {
        if (!function_exists('is_product') || !is_product()) { return; }
        $id = (int) get_queried_object_id();
        if (!$id) { return; }
        $config = self::config($id);
        if (!$config['enabled'] || !$config['columns'] || !$config['rows']) { return; }
        self::register_assets();
        wp_enqueue_style('ppg-weight-grid');
    }

    public static function assets($hook) {
        $screen = function_exists('get_current_screen') ? get_current_screen() : null;
        if (!$screen || $screen->post_type !== 'product' || !in_array($hook, array('post.php', 'post-new.php'), true)) { return; }
        wp_register_script('ppg-weight-admin', plugins_url('assets/weight-admin.js', PPG_PLUGIN_FILE), array(), PPG_VERSION, true);
        wp_enqueue_script('ppg-weight-admin');
        wp_enqueue_style('ppg-admin');
    }

    /* -------------------------------------------------------------- helpers */

    /** Positive integer id, or 0 for anything malformed. */
    private static function positive_id($value) {
        if (is_int($value)) { return $value > 0 ? $value : 0; }
        if (!is_string($value) || !preg_match('/^[1-9][0-9]*$/D', $value)) { return 0; }
        if (strlen($value) > 18) { return 0; }
        $id = (int) $value;
        return $id > 0 ? $id : 0;
    }

    /** Strict checkbox style flag. */
    private static function flag($value) {
        return in_array($value, array(1, '1', true), true) ? 1 : 0;
    }

    /** Plain text with a hard character bound. */
    private static function text($value, $max) {
        if (!is_string($value)) { return ''; }
        $clean = strip_tags($value);
        $clean = preg_replace('/[\x00-\x1F\x7F]/', ' ', $clean);
        $clean = preg_replace('/\s+/', ' ', $clean);
        if (!is_string($clean)) { $clean = $value; }
        $clean = trim($clean);
        if ($max > 0) {
            if (function_exists('mb_strlen')) {
                if (mb_strlen($clean, 'UTF-8') > $max) { $clean = mb_substr($clean, 0, $max, 'UTF-8'); }
            } elseif (strlen($clean) > $max) {
                $clean = substr($clean, 0, $max);
            }
        }
        return $clean;
    }

    /** List of values from an array or a single scalar. */
    private static function list_of($value) {
        if (is_array($value)) { return array_values($value); }
        if ($value === null || $value === '') { return array(); }
        return array($value);
    }

    /** True only for published, non-password-protected products. */
    private static function is_public_product($id) {
        if (class_exists('PPG') && is_callable(array('PPG', 'public_product'))) {
            return (bool) PPG::public_product($id);
        }
        return get_post_type($id) === 'product' && get_post_status($id) === 'publish' && !post_password_required($id);
    }
}
