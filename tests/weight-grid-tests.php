<?php
/**
 * Focused tests for PPG_Weight (per-product weight grid).
 *
 * Run with: php tests/weight-grid-tests.php
 *
 * These doubles are intentionally narrow and live in this file so the shared
 * qa/wp-stubs.php file stays untouched. The weight grid has its own
 * product-scoped nonce action and its own metadata key, so it cannot reuse
 * the gallery save action bound in the shared stub file.
 *
 * Covered: normalization, column/cell alignment, escaping, disabled and
 * empty states, save nonce/capability guards, and the product editor panel.
 */

define('ABSPATH', __DIR__ . '/');
define('PPG_PLUGIN_FILE', dirname(__DIR__) . '/portare-product-gallery.php');
define('PPG_VERSION', '0.5.0');

/* ------------------------------------------------------------ test state */

function weight_reset_state() {
    $GLOBALS['meta'] = array();
    $GLOBALS['types'] = array(10440 => 'product');
    $GLOBALS['statuses'] = array(10440 => 'publish');
    $GLOBALS['password'] = false;
    $GLOBALS['cap'] = true;
    $GLOBALS['revision'] = false;
    $GLOBALS['autosave'] = false;
    $GLOBALS['enqueued'] = array();
    $GLOBALS['registered'] = array();
    $GLOBALS['attributes'] = array();
    $_POST = array();
}

/** Register a fake taxonomy attribute: WooCommerce exposes term IDs here. */
function weight_attribute($name, $options) {
    $GLOBALS['attributes'][$name] = $options;
    $GLOBALS['terms'][$name] = array();
    foreach ($options as $index => $option) {
        $GLOBALS['terms'][$name][100 + $index] = $option;
    }
}

/** Register a fake custom (non-taxonomy) attribute: options carry names. */
function weight_custom_attribute($name, $options) {
    $GLOBALS['attributes'][$name] = array('custom' => true, 'options' => $options);
}

/* ----------------------------------------------------------- WP doubles */

function get_post_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function update_post_meta($id, $key, $value) { $GLOBALS['meta'][$id][$key] = $value; }
function get_post_type($id) { return $GLOBALS['types'][$id] ?? 'attachment'; }
function get_post_status($id) { return $GLOBALS['statuses'][$id] ?? 'draft'; }
function post_password_required($id) { return (bool) $GLOBALS['password']; }
function wp_unslash($v) { return is_array($v) ? array_map('wp_unslash', $v) : (is_string($v) ? stripslashes($v) : $v); }
function current_user_can($cap, $id = 0) { return (bool) $GLOBALS['cap']; }
function wp_is_post_revision($id) { return (bool) $GLOBALS['revision']; }
function wp_is_post_autosave($id) { return (bool) $GLOBALS['autosave']; }
function esc_attr($v) { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }
function esc_html($v) { return esc_attr($v); }
function esc_textarea($v) { return esc_attr($v); }
function esc_url($v) { return esc_attr($v); }
function checked($a, $b, $echo = true) { $s = $a == $b ? 'checked="checked"' : ''; if ($echo) { echo $s; } return $s; }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function wp_nonce_field($action, $name) { echo '<input type="hidden" name="' . esc_attr($name) . '" value="nonce-' . esc_attr($action) . '">'; }
function wp_verify_nonce($nonce, $action) {
    return is_string($nonce) && $nonce === 'valid' && $action === 'ppg_weight_save_10440';
}
function wp_register_style($handle, $src = '', $deps = array(), $ver = false) { $GLOBALS['registered'][$handle] = 'style'; }
function wp_register_script($handle, $src = '', $deps = array(), $ver = false, $in_footer = false) { $GLOBALS['registered'][$handle] = 'script'; }
function wp_enqueue_style($handle) { $GLOBALS['enqueued'][] = 'style:' . $handle; }
function wp_enqueue_script($handle) { $GLOBALS['enqueued'][] = 'script:' . $handle; }
function plugins_url($path, $file) { return 'https://example.test/plugins/ppg/' . $path; }
function get_current_screen() { return null; }
function add_action($hook, $cb, $priority = 10, $accepted = 1) { $GLOBALS['hooks'][$hook][$priority][] = $cb; }
function add_filter($hook, $cb, $priority = 10, $accepted = 1) { add_action($hook, $cb, $priority, $accepted); }
function add_shortcode($name, $cb) { $GLOBALS['shortcodes'][$name] = $cb; }
function get_queried_object_id() { return $GLOBALS['queried'] ?? 10440; }
function is_product() { return $GLOBALS['is_product'] ?? false; }
function wc_attribute_label($key) { return ucwords(str_replace(array('pa_', '-', '_'), array('', ' ', ' '), (string) $key)); }

/**
 * Minimal product double mirroring WooCommerce: a taxonomy attribute exposes
 * term IDs through get_options(), a custom attribute exposes option names.
 */
class Weight_Term {
    public $term_id;
    public $name;
    public function __construct($id, $name) { $this->term_id = $id; $this->name = $name; }
}
class Weight_Attribute {
    private $key;
    private $options;
    private $taxonomy;
    private $is_taxonomy;
    public function __construct($key, $options, $taxonomy = true) {
        $this->key = $key;
        $this->options = $options;
        $this->taxonomy = $taxonomy;
        $this->is_taxonomy = $taxonomy;
    }
    public function get_name() { return $this->key; }
    public function get_taxonomy() { return $this->key; }
    public function is_taxonomy() { return $this->is_taxonomy; }
    public function get_options() { return $this->options; }
}
class Weight_Product {
    public function get_id() { return 10440; }
    public function get_name() { return 'Kings Table'; }
    public function get_attributes() {
        $out = array();
        foreach ($GLOBALS['attributes'] as $name => $spec) {
            if (is_array($spec) && isset($spec['custom'])) {
                $out[$name] = new Weight_Attribute($name, $spec['options'], false);
            } else {
                $ids = array();
                foreach (array_keys($GLOBALS['terms'][$name]) as $id) { $ids[] = $id; }
                $out[$name] = new Weight_Attribute($name, $ids, true);
            }
        }
        return $out;
    }
}
function wc_get_product($id) { return $id === 10440 ? new Weight_Product() : false; }
function wc_get_product_terms($product_id, $taxonomy, $args = array()) {
    $terms = array();
    foreach ($GLOBALS['terms'][$taxonomy] ?? array() as $id => $name) {
        $terms[] = new Weight_Term($id, $name);
    }
    return $terms;
}

/* ----------------------------------------------------------- the class */

require __DIR__ . '/../includes/class-ppg-weight.php';

$count = 0;
function test($condition, $label) {
    global $count;
    $count++;
    if (!$condition) { fwrite(STDERR, "FAIL: $label\n"); exit(1); }
}

/* ------------------------------------------------------------ normalize */

weight_reset_state();
$defaults = PPG_Weight::defaults();
test($defaults['enabled'] === 0, 'weight grid disabled by default');
test($defaults['corner'] === '', 'no corner label by default');
test($defaults['columns'] === array(), 'no columns by default');
test($defaults['rows'] === array(), 'no rows by default');

$raw = array(
    'enabled' => '1',
    'corner' => '30" x 72" x 36"',
    'columns' => array('Western Maple', 'Red Alder', 'Ash', 'Black Walnut'),
    'rows' => array(
        array('label' => 'Total Weight', 'cells' => array('57 lb', '56 lb', '81 lb', '74 lb')),
    ),
);
$config = PPG_Weight::sanitize($raw);
test($config['enabled'] === 1, 'enabled flag accepted');
test($config['corner'] === '30" x 72" x 36"', 'corner label preserved');
test(count($config['columns']) === 4, 'four columns normalized');
test($config['columns'][0] === 'Western Maple', 'first column preserved');
test(count($config['rows']) === 1, 'one row normalized');
test($config['rows'][0]['label'] === 'Total Weight', 'row label preserved');
test($config['rows'][0]['cells'] === array('57 lb', '56 lb', '81 lb', '74 lb'), 'cells aligned to columns');

/* A blank column heading is dropped, and its cell leaves with it. */
$config = PPG_Weight::sanitize(array(
    'columns' => array('Maple', '', 'Walnut'),
    'rows' => array(array('label' => 'Weight', 'cells' => array('10 lb', '20 lb', '30 lb'))),
));
test(count($config['columns']) === 2, 'blank column heading dropped');
test($config['columns'] === array('Maple', 'Walnut'), 'remaining columns keep order');
test($config['rows'][0]['cells'] === array('10 lb', '30 lb'), 'dropped column takes its cell');

/* A short row is padded so every row matches the column count. */
$config = PPG_Weight::sanitize(array(
    'columns' => array('Maple', 'Walnut', 'Ash'),
    'rows' => array(array('label' => 'Weight', 'cells' => array('10 lb'))),
));
test(count($config['rows'][0]['cells']) === 3, 'short row padded to column count');
test($config['rows'][0]['cells'] === array('10 lb', '', ''), 'padding uses empty strings');

/* Empty rows are discarded rather than rendered as empty bands. */
$config = PPG_Weight::sanitize(array(
    'columns' => array('Maple'),
    'rows' => array(
        array('label' => '', 'cells' => array('')),
        array('label' => 'Weight', 'cells' => array('10 lb')),
    ),
));
test(count($config['rows']) === 1, 'fully empty row dropped');

/* Values are plain text with a hard bound. */
$config = PPG_Weight::sanitize(array(
    'corner' => '<script>alert(1)</script>',
    'columns' => array(str_repeat('x', 200)),
    'rows' => array(array('label' => str_repeat('y', 200), 'cells' => array('<b>bold</b>'))),
));
test(strpos($config['corner'], '<script>') === false, 'corner label strips tags');
test(mb_strlen($config['columns'][0]) === 40, 'column heading length bounded');
test(mb_strlen($config['rows'][0]['label']) === 40, 'row label length bounded');
test($config['rows'][0]['cells'][0] === 'bold', 'cell value strips tags');

/* Malformed input is safe. */
foreach (array(null, 'bad', 42, array('columns' => 'bad', 'rows' => 'bad')) as $bad) {
    $config = PPG_Weight::sanitize($bad);
    test(is_array($config) && isset($config['columns'], $config['rows']), 'malformed input normalizes safely');
}
$config = PPG_Weight::sanitize(array('enabled' => array('1'), 'corner' => array('x')));
test($config['enabled'] === 0, 'structured flag rejected');
test($config['corner'] === '', 'structured corner rejected');

/* Column and row counts are bounded. */
$config = PPG_Weight::sanitize(array(
    'columns' => array_map(function ($i) { return 'c' . $i; }, range(1, 40)),
    'rows' => array_map(function ($i) { return array('label' => 'r' . $i, 'cells' => array('v')); }, range(1, 40)),
));
test(count($config['columns']) === 12, 'column count capped at 12');
test(count($config['rows']) === 20, 'row count capped at 20');

/* ---------------------------------------------------------------- render */

weight_reset_state();
test(PPG_Weight::render(10440) === '', 'disabled grid renders nothing');

$grid = array(
    'enabled' => 1,
    'corner' => '30" x 72" x 36"',
    'columns' => array('Western Maple', 'Red Alder', 'Ash', 'Black Walnut'),
    'rows' => array(
        array('label' => 'Total Weight', 'cells' => array('57 lb', '56 lb', '81 lb', '74 lb')),
    ),
);
$GLOBALS['meta'][10440]['_ppg_weight'] = $grid;
$html = PPG_Weight::render(10440);
test(strpos($html, 'ppg-weight__table') !== false, 'grid table rendered');
test(strpos($html, 'Western Maple') !== false, 'column heading rendered');
test(strpos($html, 'Total Weight') !== false, 'row label rendered');
test(strpos($html, '57 lb') !== false, 'cell value rendered');
test(strpos($html, '30&quot; x 72&quot; x 36&quot;') !== false, 'corner label escaped');
test(strpos($html, '<th scope="col">') !== false, 'column headings are scoped headers');
test(strpos($html, '<th scope="row">') !== false, 'row labels are scoped headers');
test(strpos($html, '<caption') !== false, 'grid has an accessible caption');

/* Escaping: markup must never reach the page as markup. */
$GLOBALS['meta'][10440]['_ppg_weight']['rows'][0]['cells'][0] = '<img src=x onerror=alert(1)>';
$html = PPG_Weight::render(10440);
test(strpos($html, '<img src=x') === false, 'cell markup never reaches the page');
test(strpos($html, 'onerror=alert(1)') === false, 'event handler text never reaches the page');

/* Residual special characters are still escaped on output. */
$GLOBALS['meta'][10440]['_ppg_weight']['rows'][0]['cells'][0] = '57 lb & <b>';
$html = PPG_Weight::render(10440);
test(strpos($html, '<b>') === false, 'residual markup is not emitted raw');
test(strpos($html, '57 lb &amp;') !== false, 'ampersand is escaped in the rendered cell');

/* Empty grids render nothing. */
$GLOBALS['meta'][10440]['_ppg_weight'] = array('enabled' => 1, 'columns' => array(), 'rows' => array());
test(PPG_Weight::render(10440) === '', 'enabled grid without data renders nothing');
$GLOBALS['meta'][10440]['_ppg_weight'] = array('enabled' => 1, 'columns' => array('Maple'), 'rows' => array());
test(PPG_Weight::render(10440) === '', 'enabled grid without rows renders nothing');

/* Unpublished and password-protected products never expose the grid. */
$GLOBALS['meta'][10440]['_ppg_weight'] = $grid;
$GLOBALS['statuses'][10440] = 'draft';
test(PPG_Weight::render(10440) === '', 'draft product renders nothing');
$GLOBALS['statuses'][10440] = 'publish';
$GLOBALS['password'] = true;
test(PPG_Weight::render(10440) === '', 'password-protected product renders nothing');
$GLOBALS['password'] = false;
test(PPG_Weight::render(10440) !== '', 'published product renders the grid');

/* Malformed ids never render. */
foreach (array(null, 0, -1, 'bad', '10440x', array(10440), '10440.5') as $bad) {
    test(PPG_Weight::render($bad) === '', 'malformed id renders nothing');
}

/* ------------------------------------------------------------------ save */

weight_reset_state();
$valid = array(
    'ppg_weight_present' => '1',
    'ppg_weight_nonce' => 'valid',
    'ppg_weight' => array(
        'enabled' => '1',
        'corner' => '30" x 72" x 36"',
        'columns' => array('Maple', 'Walnut'),
        'rows' => array(array('label' => 'Total Weight', 'cells' => array('10 lb', '20 lb'))),
    ),
);
$_POST = $valid;
$GLOBALS['cap'] = false;
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'unauthorized save rejected');
$GLOBALS['cap'] = true;
$_POST['ppg_weight_nonce'] = 'bad';
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'invalid nonce rejected');
$_POST['ppg_weight_nonce'] = array('valid');
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'structured nonce rejected');
$_POST = $valid;
$GLOBALS['revision'] = true;
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'revision guard');
$GLOBALS['revision'] = false;
$GLOBALS['autosave'] = true;
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'autosave guard');
$GLOBALS['autosave'] = false;
$GLOBALS['types'][10440] = 'page';
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'non-product guard');
$GLOBALS['types'][10440] = 'product';

$_POST = $valid;
PPG_Weight::save(10440);
test(isset($GLOBALS['meta'][10440]['_ppg_weight']), 'valid save stores the grid');
test($GLOBALS['meta'][10440]['_ppg_weight']['enabled'] === 1, 'saved grid keeps the enabled flag');
test(count($GLOBALS['meta'][10440]['_ppg_weight']['columns']) === 2, 'saved grid keeps both columns');
test($GLOBALS['meta'][10440]['_ppg_weight']['rows'][0]['cells'] === array('10 lb', '20 lb'), 'saved grid keeps aligned cells');
test(count($GLOBALS['meta'][10440]) === 1, 'only the weight grid metadata changed');

/* A malformed submission is stored safely, not merged into old data. */
$_POST = $valid;
$_POST['ppg_weight'] = 'bad';
PPG_Weight::save(10440);
test($GLOBALS['meta'][10440]['_ppg_weight']['columns'] === array(), 'malformed grid save is safe');

/* Without the marker field an unrelated submission never writes. */
weight_reset_state();
$_POST = array('ppg_weight_nonce' => 'valid');
PPG_Weight::save(10440);
test(!$GLOBALS['meta'], 'missing marker field does not write');

/* ------------------------------------------------------- early stylesheet */

/* The grid renders after wp_head on a product page, so its stylesheet must be
   requested early or the table flashes unstyled. It must load only on pages
   that actually show a grid. */
weight_reset_state();
$GLOBALS['is_product'] = true;
$GLOBALS['meta'][10440]['_ppg_weight'] = $grid;
PPG_Weight::front_assets();
test(in_array('style:ppg-weight-grid', $GLOBALS['enqueued'], true), 'weight grid stylesheet loads early on a product page');

weight_reset_state();
$GLOBALS['is_product'] = true;
PPG_Weight::front_assets();
test(!in_array('style:ppg-weight-grid', $GLOBALS['enqueued'], true), 'no stylesheet on a product page without a grid');

weight_reset_state();
$GLOBALS['is_product'] = true;
$GLOBALS['meta'][10440]['_ppg_weight'] = array('enabled' => 1, 'columns' => array('Maple'), 'rows' => array());
PPG_Weight::front_assets();
test(!in_array('style:ppg-weight-grid', $GLOBALS['enqueued'], true), 'no stylesheet when the grid has no rows');

weight_reset_state();
$GLOBALS['is_product'] = false;
$GLOBALS['meta'][10440]['_ppg_weight'] = $grid;
PPG_Weight::front_assets();
test(!in_array('style:ppg-weight-grid', $GLOBALS['enqueued'], true), 'no stylesheet outside a product page');

/* ------------------------------------------------------------- the panel */

weight_reset_state();
$GLOBALS['meta'][10440]['_ppg_weight'] = $grid;
weight_attribute('pa_portare-wood-options', array('Ash', 'Maple', 'Walnut'));
weight_custom_attribute('Custom Finish', array('Natural', 'Ebony'));
ob_start();
PPG_Weight::panel(10440);
$panel = ob_get_clean();
test(strpos($panel, 'ppg_weight_nonce') !== false, 'panel has its own product-scoped nonce');
test(strpos($panel, 'ppg_weight_present') !== false, 'panel marks its own submission');
test(strpos($panel, 'name="ppg_weight[enabled]"') !== false, 'panel has an enabled control');
test(strpos($panel, 'name="ppg_weight[corner]"') !== false, 'panel has a corner control');
test(strpos($panel, 'name="ppg_weight[columns][0]"') !== false, 'panel lists column headings');
test(strpos($panel, 'name="ppg_weight[rows][0][label]"') !== false, 'panel lists row labels');
test(strpos($panel, 'name="ppg_weight[rows][0][cells][0]"') !== false, 'panel lists row cells');
test(strpos($panel, 'ppg-weight-admin__add-column') !== false, 'panel can add a column');
test(strpos($panel, 'ppg-weight-admin__add-row') !== false, 'panel can add a row');
test(strpos($panel, 'ppg-weight-admin__remove-column') !== false, 'panel can remove a column');
test(strpos($panel, 'ppg-weight-admin__remove-row') !== false, 'panel can remove a row');
test(strpos($panel, 'Ash') !== false, 'panel offers product option names');
test(strpos($panel, 'ppg-weight-admin__option-group') !== false, 'panel offers the product option sets');
test(strpos($panel, '<script type="application/json" class="ppg-weight-admin__data">') !== false, 'panel ships its data as JSON');
preg_match('/class="ppg-weight-admin__data">(.*?)<\/script>/s', $panel, $match);
$data = json_decode($match[1], true);
test(is_array($data) && isset($data['options']), 'panel data carries the option groups');
test(isset($data['options']['Portare Wood Options']), 'option group is keyed by its label');
test(in_array('Ash', $data['options']['Portare Wood Options'], true), 'option group maps to its names');

/* WooCommerce exposes a taxonomy attribute as term IDs, not term objects, so
   the names must be resolved from the product's terms. */
weight_reset_state();
weight_attribute('pa_portare-wood-options', array('Ash', 'Maple', 'Walnut'));
$groups = PPG_Weight::option_labels(10440);
test(isset($groups['Portare Wood Options']), 'taxonomy attribute is resolved to a labelled group');
test($groups['Portare Wood Options'] === array('Ash', 'Maple', 'Walnut'), 'taxonomy term IDs resolve to their names in product order');

/* A custom (non-taxonomy) attribute already carries its option names. */
weight_reset_state();
weight_custom_attribute('Custom Finish', array('Natural', 'Ebony'));
$groups = PPG_Weight::option_labels(10440);
test(isset($groups['Custom Finish']), 'custom attribute is offered');
test($groups['Custom Finish'] === array('Natural', 'Ebony'), 'custom attribute keeps its option names');

/* A product with no attributes offers nothing and does not break. */
weight_reset_state();
test(PPG_Weight::option_labels(10440) === array(), 'no attributes yields no option groups');
weight_reset_state();
test(PPG_Weight::option_labels(0) === array(), 'an invalid id yields no option groups');
test(PPG_Weight::option_labels('bad') === array(), 'a malformed id yields no option groups');

/* The panel must not render an empty submit button or an unsafe attribute. */
test(strpos($panel, 'type="submit"') === false, 'panel has no submit button');
test(strpos($panel, '<script>alert') === false, 'panel contains no inline script');

echo "PASS: $count assertions\n";
