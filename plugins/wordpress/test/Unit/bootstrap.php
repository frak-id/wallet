<?php
/*
 * Unit-suite bootstrap: the WordPress functions the plugin classes call, backed
 * by the in-memory stores on Frak_Test_Wp. PHPUnit loads this once per process,
 * so tests share these doubles instead of declaring their own. Call
 * Frak_Test_Wp::reset() from setUp() to start from empty stores.
 */

if ( ! defined( 'MINUTE_IN_SECONDS' ) ) {
	define( 'MINUTE_IN_SECONDS', 60 );
}

/** In-memory WordPress state a test can seed and inspect. */
class Frak_Test_Wp {

	public const HOME_URL = 'https://shop.example.com';

	/** @var array<string, mixed> */
	public static array $options = array();

	/** @var array<string, mixed> */
	public static array $transients = array();

	/** @var string[] One `function:key` entry per option or transient write or delete. */
	public static array $writes = array();

	/** @var string[] URL of every wp_remote_get() call. */
	public static array $remote_calls = array();

	/** @var array<string, mixed> What wp_remote_get() answers. */
	public static array $remote_response = array();

	/** @var string[] Every script passed to wp_add_inline_script(). */
	public static array $inline_scripts = array();

	public static function reset(): void {
		self::$options         = array();
		self::$transients      = array();
		self::$writes          = array();
		self::$remote_calls    = array();
		self::$inline_scripts  = array();
		self::$remote_response = array(
			'response' => array( 'code' => 200 ),
			'body'     => '{"merchantId":"0a799880-ba54-4276-a734-db8721911bab","name":"Resolved Store"}',
		);
	}

	/**
	 * A stored `frak_merchant` record for the test site, production by default.
	 *
	 * @param array<string, mixed> $overrides Fields to replace.
	 * @return array<string, mixed>
	 */
	public static function merchant_record( array $overrides = array() ): array {
		return array_merge(
			array(
				'id'          => '11111111-2222-4333-8444-555555555555',
				'name'        => 'Cached Store',
				'domain'      => 'shop.example.com',
				'resolved_at' => 1700000000,
				'env'         => 'prod',
			),
			$overrides
		);
	}
}

Frak_Test_Wp::reset();

function get_option( $key, $fallback = false ) {
	return array_key_exists( $key, Frak_Test_Wp::$options ) ? Frak_Test_Wp::$options[ $key ] : $fallback;
}

function update_option( $key, $value, $autoload = null ) {
	Frak_Test_Wp::$writes[]        = 'update_option:' . $key;
	Frak_Test_Wp::$options[ $key ] = $value;
	return true;
}

function delete_option( $key ) {
	Frak_Test_Wp::$writes[] = 'delete_option:' . $key;
	unset( Frak_Test_Wp::$options[ $key ] );
	return true;
}

function get_transient( $key ) {
	return Frak_Test_Wp::$transients[ $key ] ?? false;
}

function set_transient( $key, $value, $expiration = 0 ) {
	Frak_Test_Wp::$writes[]           = 'set_transient:' . $key;
	Frak_Test_Wp::$transients[ $key ] = $value;
	return true;
}

function delete_transient( $key ) {
	Frak_Test_Wp::$writes[] = 'delete_transient:' . $key;
	unset( Frak_Test_Wp::$transients[ $key ] );
	return true;
}

function home_url() {
	return Frak_Test_Wp::HOME_URL;
}

function wp_parse_url( $url, $component = -1 ) {
	return parse_url( $url, $component );
}

function add_query_arg( $key, $value, $url ) {
	return $url . '?' . http_build_query( array( $key => $value ) );
}

function wp_json_encode( $value, $flags = 0 ) {
	return json_encode( $value, $flags );
}

function get_bloginfo( $show = '' ) {
	return 'Test Store';
}

function did_action( $hook ) {
	return 0;
}

function wp_remote_get( $url, $args = array() ) {
	Frak_Test_Wp::$remote_calls[] = $url;
	return Frak_Test_Wp::$remote_response;
}

function is_wp_error( $thing ) {
	return false;
}

function wp_remote_retrieve_response_code( $response ) {
	return $response['response']['code'];
}

function wp_remote_retrieve_body( $response ) {
	return $response['body'];
}

function wp_enqueue_script( $handle, $src = '', $deps = array(), $ver = false, $args = array() ) {
	return true;
}

function wp_add_inline_script( $handle, $data, $position = 'after' ) {
	Frak_Test_Wp::$inline_scripts[] = $data;
	return true;
}

require_once __DIR__ . '/../../vendor/autoload.php';
