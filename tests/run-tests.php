<?php
require __DIR__.'/../qa/wp-stubs.php';
require __DIR__.'/../includes/class-ppg.php';
require __DIR__.'/../includes/class-ppg-admin.php';
$count=0;
function test($condition,$label){global $count;$count++;if(!$condition){fwrite(STDERR,"FAIL: $label\n");exit(1);}}
$c=PPG::sanitize_config(null);
test($c===PPG::config_defaults(),'config defaults');
foreach(array(null,array(),new stdClass(),'-1','0','01','1a','1.0','1e2','+1',' 1','1 ','999999999999999999999999') as $bad){test(PPG::id($bad)===0,'reject malformed ID');}
test(PPG::id('10440')===10440,'valid ID');
foreach(array(null,array(),new stdClass(),'yes','true','1garbage',2,-1) as $bad){test(PPG::flag($bad)===0,'strict booleans');}
test(PPG::flag('1')===1,'literal checkbox flag');
$c=PPG::sanitize_config(array('enabled'=>array(1),'placement'=>'<style>','quote_enabled'=>'0','autoplay'=>'1','interval'=>999,'text_side'=>'right','quote_align'=>'center'));
test($c['enabled']===0,'structured flag rejected');test($c['placement']==='auto','placement allowlist');test($c['quote_enabled']===0,'quote off');test($c['interval']===120,'interval maximum');test($c['text_side']==='right','right side');test($c['quote_align']==='center','center quote');
test(PPG::sanitize_config(array('interval'=>-2))['interval']===1,'interval minimum');
test(PPG::sanitize_config(array('interval'=>array(9)))['interval']===5,'structured number default');
$s=PPG::sanitize_settings(array('font'=>'Arial;position:fixed','text_color'=>'red','title_color'=>'#ABCDEF','gap'=>-5,'radius'=>10000,'duration'=>array(2),'text_fade'=>'garbage','transition'=>'evil'));
test($s['font']==='inherit','font allowlist');test($s['text_color']==='#16354b','color rejected');test($s['title_color']==='#abcdef','color canonical');test($s['gap']===0,'gap clamp');test($s['radius']===100,'radius clamp');test($s['duration']===250,'structured duration rejected');test($s['text_fade']===0,'text fade strict');test($s['transition']==='fade','transition allowlist');
test(count(PPG::sanitize_settings('bad'))===count(PPG::setting_specs()),'settings defaults cover every field');
$rows=PPG::sanitize_slides(array('bad',array('id'=>12,'description'=>'<p>Paragraph <strong>bold</strong></p><script>x</script>','x'=>-8,'y'=>200,'zoom'=>500),array('id'=>12),array('id'=>99),array('id'=>'-11'),array('id'=>array(11))));
test(count($rows)===1,'slides validate and dedupe');test($rows[0]['x']===0,'focus minimum');test($rows[0]['y']===100,'focus maximum');test($rows[0]['zoom']===200,'zoom maximum');test(strpos($rows[0]['description'],'<script>')===false,'rich text passes KSES');test(!isset($GLOBALS['kses_allow']['p']['style']),'no style allowlist');test(isset($GLOBALS['kses_allow']['a']['href']),'rich links allowed');test(PPG::sanitize_slides('bad')===array(),'malformed slide structure');
$GLOBALS['meta'][10440]['_ppg_slides']=array(array('id'=>12,'description'=>'Custom'),array('id'=>11,'description'=>'Ignored featured text','x'=>17,'y'=>81,'zoom'=>160));
$rows=PPG::slide_rows(new WC_Product());test(array_column($rows,'id')===array(11,12),'featured initial custom list');
test($rows[0]['x']===17.0 && $rows[0]['y']===81.0 && $rows[0]['zoom']===160.0,'featured framing survives normalization');
$html=PPG::render(10440);test(strpos($html,'class="ppg"')!==false,'render root');test(strpos($html,'&lt;script&gt;')!==false,'title escaped');test(strpos($html,'data-pqb-product="10440"')!==false,'PQB reuse');test(strpos($html,'data-text-side="left"')!==false,'text default');test(strpos($html,'Ignored featured text')===false,'featured description fixed');test(strpos($html,'Full product description')!==false,'full description');test(strpos($html,'class="price"')===false,'no prices');
preg_match('/<script class="ppg-data" type="application\/json">(.*?)<\/script>/s',$html,$match);$data=json_decode($match[1],true);test(count($data['slides'])===2,'JSON slide count');test($data['slides'][0]['description']===$data['defaultDescription'],'featured description fallback');test($data['slides'][1]['description']==='Custom','custom image description');
foreach(array('bad','-10440','10440x',array(10440),'') as $id){test(PPG::shortcode(array('product_id'=>$id))==='','shortcode rejects invalid explicit ID');}
test(PPG::shortcode()!=='','shortcode current product');
$GLOBALS['statuses'][10440]='draft';test(PPG::render(10440)==='','draft inaccessible');$GLOBALS['statuses'][10440]='private';test(PPG::render(10440)==='','private inaccessible');$GLOBALS['statuses'][10440]='publish';$GLOBALS['password']=true;test(PPG::render(10440)==='','password inaccessible');$GLOBALS['password']=false;
reset_state();test(!PPG::should_auto(10440),'automatic disabled default');PPG::auto_hooks();test(!$GLOBALS['removed'],'disabled hooks untouched');
$GLOBALS['meta'][10440]['_ppg_config']=array('enabled'=>1,'placement'=>'shortcode');test(!PPG::should_auto(10440),'shortcode mode no auto');
$GLOBALS['meta'][10440]['_ppg_config']=array('enabled'=>1);PPG::auto_hooks();test(count($GLOBALS['removed'])===4,'only opted in three WC hooks and PQB removed');test($GLOBALS['removed'][3][2]===32,'PQB actual priority');PPG::register_assets();test(count($GLOBALS['enqueued'])===2,'auto assets without render/standard hooks');
reset_state();$GLOBALS['meta'][10440]['_ppg_config']=array('enabled'=>1,'quote_enabled'=>0);PPG::auto_hooks();test(count($GLOBALS['removed'])===4,'automatic quote disabled suppresses original PQB hook');
reset_state();$valid=array('ppg_present'=>'1','ppg_slides_present'=>'1','ppg_nonce'=>'valid','ppg_config'=>array('enabled'=>1,'text_side'=>'right'),'ppg_slides'=>array(array('id'=>12,'description'=>'<p>Row</p>')));
$_POST=$valid;$GLOBALS['cap']=false;PPG_Admin::save(10440);test(!$GLOBALS['meta'],'unauthorized save');$GLOBALS['cap']=true;$_POST['ppg_nonce']='bad';PPG_Admin::save(10440);test(!$GLOBALS['meta'],'invalid nonce');$_POST['ppg_nonce']=array('valid');PPG_Admin::save(10440);test(!$GLOBALS['meta'],'structured nonce rejected');$_POST=$valid;$GLOBALS['revision']=true;PPG_Admin::save(10440);test(!$GLOBALS['meta'],'revision guard');$GLOBALS['revision']=false;$GLOBALS['autosave']=true;PPG_Admin::save(10440);test(!$GLOBALS['meta'],'autosave guard');$GLOBALS['autosave']=false;$GLOBALS['types'][10440]='page';PPG_Admin::save(10440);test(!$GLOBALS['meta'],'nonproduct guard');$GLOBALS['types'][10440]='product';PPG_Admin::save(10440);test($GLOBALS['meta'][10440]['_ppg_config']['enabled']===1,'valid config save');test($GLOBALS['meta'][10440]['_ppg_slides'][0]['id']===12,'valid slides save');test(count($GLOBALS['meta'][10440])===2,'only plugin metadata changed');
$_POST=$valid;$_POST['ppg_config']='bad';$_POST['ppg_slides']='bad';PPG_Admin::save(10440);test($GLOBALS['meta'][10440]['_ppg_slides']===array(),'malformed slides save safe');test($GLOBALS['meta'][10440]['_ppg_config']===PPG::config_defaults(),'malformed config save safe');
PPG_Admin::settings();test($GLOBALS['registered'][1]==='ppg_settings','Settings API option');test($GLOBALS['registered'][2]['sanitize_callback']===array('PPG','sanitize_settings'),'Settings API sanitizer');
$GLOBALS['post']=(object)array('ID'=>10440,'post_type'=>'product');ob_start();PPG_Admin::panel();$panel=ob_get_clean();test(strpos($panel,'ppg_nonce')!==false,'product panel nonce');test(strpos($panel,'ppg_slides[0][description]')!==false,'keyed row descriptions');test(strpos($panel,'ppg-row-template')!==false,'dynamic row template');test(strpos($panel,'ppg-remove')!==false,'association removal UI');
test(strpos($panel,'value="[portare_product_gallery product_id=&quot;10440&quot;]"')!==false,'product-specific escaped shortcode');
test(strpos($panel,'id="ppg_shortcode" class="code" readonly')!==false,'shortcode read only and not a saved field');
test(strpos($panel,'type="button" class="button ppg-copy-shortcode"')!==false,'copy button cannot submit product');
test(strpos($panel,'aria-live="polite"')!==false,'accessible copy feedback');
reset_state();$html=PPG::render(10440);test(substr_count($html,'class="ppg-thumb"')===6,'fallback more than four thumbnails');
test(count($GLOBALS['attachment_image_calls'])===6,'one responsive thumbnail per slide');
foreach($GLOBALS['attachment_image_calls'] as $call){
 test($call['size']==='medium_large','filmstrip uses uncropped higher-resolution image family');
 test($call['attrs']['sizes']==='(max-width: 767px) 25vw, 20vw','filmstrip supplies bounded responsive source sizes');
 test($call['attrs']['loading']==='lazy','filmstrip retains lazy loading');
 test($call['attrs']['decoding']==='async','filmstrip decoding does not block rendering');
}

$GLOBALS['meta'][10440]['_ppg_slides']=array(array('id'=>12,'description'=>'</script><p>Safe</p>'));$html=PPG::render(10440);test(strpos($html,'\\u003C')!==false,'JSON HEX protects script context');
$c=PPG::sanitize_config(array('main_arrows'=>'0','thumb_arrows'=>'1'));test($c['main_arrows']===0 && $c['thumb_arrows']===1,'independent arrow flags');
foreach(array('true',array(1),'garbage') as $bad){test(PPG::sanitize_config(array('main_arrows'=>$bad))['main_arrows']===0,'main arrow flag strict');}
reset_state();$GLOBALS['meta'][10440]['_ppg_config']=array('main_arrows'=>0,'thumb_arrows'=>0);$html=PPG::render(10440);test(strpos($html,'ppg-prev')===false && strpos($html,'ppg-strip-prev')===false,'both arrow sets disabled');test(strpos($html,'ppg-toolbar')===false,'no bottom toolbar');test(strpos($html,'ppg-play')===false,'autoplay off emits no play icon');
$GLOBALS['meta'][10440]['_ppg_config']=array('main_arrows'=>1,'thumb_arrows'=>0,'autoplay'=>1);$html=PPG::render(10440);test(strpos($html,'ppg-prev')!==false && strpos($html,'ppg-strip-prev')===false,'main arrows independent');test(strpos($html,'ppg-icon-pause')!==false,'autoplay has discreet pause SVG');
$GLOBALS['meta'][10440]['_ppg_config']=array('main_arrows'=>0,'thumb_arrows'=>1);$html=PPG::render(10440);test(strpos($html,'ppg-prev')===false && strpos($html,'ppg-strip-prev')!==false,'strip arrows independent');
foreach(array(null,'bad','CONTAIN',array('contain'),1) as $bad){
 $r=PPG::sanitize_slides(array(array('id'=>11,'fit'=>$bad)));
 test($r[0]['fit']==='cover','absent/invalid/structured fit defaults to cover');
}
foreach(array(array(240,276),array(1600,1000),array(1000,1000)) as $dimensions){
 $GLOBALS['image_dimensions'][11]=$dimensions;
 foreach(array('cover','contain') as $fit){
  $GLOBALS['meta'][10440]['_ppg_slides']=array(array('id'=>11,'fit'=>$fit,'x'=>17,'y'=>81,'zoom'=>160));
  $h=PPG::render(10440);
  test((strpos($h,'data-ppg-fit="contain"')!==false)===($fit==='contain'),'server fit is explicit regardless of orientation');
  test(substr_count($h,'class="ppg-fit-backdrop"')===($fit==='contain'?1:0),'server backdrop only for explicit contain');
  test(strpos($h,'class="ppg-slide"')!==false,'server image and backdrop share a slide layer');
  if($fit==='contain'){test(strpos($h,'alt="" aria-hidden="true" role="presentation"')!==false,'server backdrop is decorative without JavaScript');}
  $r=PPG::slide_rows(new WC_Product());
  test($r[0]['fit']===$fit && $r[0]['zoom']===160.0,'featured fit and saved zoom retained');
 }
}
$GLOBALS['post']=(object)array('ID'=>10440,'post_type'=>'product');
ob_start();PPG_Admin::panel();$fit_panel=ob_get_clean();
test(strpos($fit_panel,'name="ppg_slides[0][fit]"')!==false,'featured image has per-image control');
test(strpos($fit_panel,'value="contain" selected="selected"')!==false,'saved fit renders selected');
test(strpos($fit_panel,'ppg_slides[__INDEX__][fit]')!==false,'new-image template includes fit control');
$_POST=$valid;$_POST['ppg_slides']=array(array('id'=>11,'fit'=>'contain','x'=>17,'y'=>81,'zoom'=>160),array('id'=>12,'fit'=>'cover'));PPG_Admin::save(10440);
test($GLOBALS['meta'][10440]['_ppg_slides'][0]['fit']==='contain','authorized save persists fit');
test($GLOBALS['meta'][10440]['_ppg_slides'][1]['fit']==='cover','fit belongs to image row');
$GLOBALS['featured_as_string']=true;
$r=PPG::slide_rows(new WC_Product());
test($r[0]['fit']==='contain' && $r[0]['x']===17.0 && $r[0]['zoom']===160.0,'WooCommerce string featured ID retains explicit fit and framing');
test(strpos(PPG::render(10440),'data-ppg-fit="contain"')!==false,'string featured ID renders contain initially');
unset($GLOBALS['featured_as_string'],$GLOBALS['image_dimensions']);
foreach(array(null,'bad','WHITE',array('white'),1,'#fff','white" onclick="bad') as $bad){
 $r=PPG::sanitize_slides(array(array('id'=>11,'fit_background'=>$bad)));
 test($r[0]['fit_background']==='blur','background rejects invalid/structured/free-form colors');
}
foreach(array('cover','contain') as $fit){foreach(array('blur','white','black') as $bg){
 $GLOBALS['meta'][10440]['_ppg_slides']=array(array('id'=>11,'fit'=>$fit,'fit_background'=>$bg));
 $h=PPG::render(10440);
 test(substr_count($h,'class="ppg-fit-backdrop"')===($fit==='contain'&&$bg==='blur'?1:0),'only blurred contain has decorative image');
 test((strpos($h,'data-ppg-background="'.$bg.'"')!==false)===($fit==='contain'),'server background only on fit layer');
}}
ob_start();PPG_Admin::panel();$bg_panel=ob_get_clean();
test(strpos($bg_panel,'ppg_slides[0][fit_background]')!==false,'featured background control');
test(strpos($bg_panel,'ppg_slides[__INDEX__][fit_background]')!==false,'new image background control');
$_POST=$valid;$_POST['ppg_slides']=array(array('id'=>11,'fit'=>'contain','fit_background'=>'white'),array('id'=>12,'fit'=>'cover','fit_background'=>'black'));PPG_Admin::save(10440);
test($GLOBALS['meta'][10440]['_ppg_slides'][0]['fit_background']==='white','authorized save persists white');
test($GLOBALS['meta'][10440]['_ppg_slides'][1]['fit_background']==='black','cover preserves inactive preference');
echo "PASS: $count assertions\n";
