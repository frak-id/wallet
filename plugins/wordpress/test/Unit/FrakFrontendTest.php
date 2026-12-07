<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

/** FRAK_ENV cannot be undefined in one process: every case that defines it runs isolated. */
final class FrakFrontendTest extends TestCase {

	private const CACHED_ID = '11111111-2222-4333-8444-555555555555';

	protected function setUp(): void {
		Frak_Test_Wp::reset();
	}

	public function testACachedRecordForThisHostAndEnvironmentPrintsItsMerchantId(): void {
		Frak_Test_Wp::$options['frak_merchant'] = Frak_Test_Wp::merchant_record();

		$this->assertSame( self::CACHED_ID, $this->printed_config()['metadata']['merchantId'] );
		$this->assertSame( 'Test Store', $this->printed_config()['metadata']['name'] );
	}

	public function testNoRecordPrintsNoMerchantIdAndResolvesNothing(): void {
		$this->assertArrayNotHasKey( 'merchantId', $this->printed_config()['metadata'] );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
		$this->assertSame( array(), Frak_Test_Wp::$writes );
		$this->assertSame( array(), Frak_Test_Wp::$options );
		$this->assertSame( array(), Frak_Test_Wp::$transients );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function testAProductionRecordIsNotPrintedOnTheDevStack(): void {
		define( 'FRAK_ENV', 'dev' );
		$record                                 = Frak_Test_Wp::merchant_record( array( 'env' => 'prod' ) );
		Frak_Test_Wp::$options['frak_merchant'] = $record;

		$this->assertArrayNotHasKey( 'merchantId', $this->printed_config()['metadata'] );
		$this->assertSame( $record, Frak_Test_Wp::$options['frak_merchant'] );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
		$this->assertSame( array(), Frak_Test_Wp::$writes );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function testARecordWithoutAnEnvIsProductionAndNotPrintedOnTheDevStack(): void {
		define( 'FRAK_ENV', 'dev' );
		$record = Frak_Test_Wp::merchant_record();
		unset( $record['env'] );
		Frak_Test_Wp::$options['frak_merchant'] = $record;

		$this->assertArrayNotHasKey( 'merchantId', $this->printed_config()['metadata'] );
		$this->assertSame( $record, Frak_Test_Wp::$options['frak_merchant'] );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
		$this->assertSame( array(), Frak_Test_Wp::$writes );
	}

	public function testADevRecordIsNotPrintedOnTheProductionStack(): void {
		$record                                 = Frak_Test_Wp::merchant_record( array( 'env' => 'dev' ) );
		Frak_Test_Wp::$options['frak_merchant'] = $record;

		$this->assertArrayNotHasKey( 'merchantId', $this->printed_config()['metadata'] );
		$this->assertSame( $record, Frak_Test_Wp::$options['frak_merchant'] );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
		$this->assertSame( array(), Frak_Test_Wp::$writes );
	}

	public function testARecordForAnotherDomainIsNotPrintedAndNothingIsResolved(): void {
		$record                                 = Frak_Test_Wp::merchant_record( array( 'domain' => 'other.example.org' ) );
		Frak_Test_Wp::$options['frak_merchant'] = $record;

		$this->assertArrayNotHasKey( 'merchantId', $this->printed_config()['metadata'] );
		$this->assertSame( $record, Frak_Test_Wp::$options['frak_merchant'] );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
		$this->assertSame( array(), Frak_Test_Wp::$writes );
	}

	public function testAnIdWithAClosingScriptTagIsPrintedEscaped(): void {
		$id                                     = 'x</script><script>alert(1)</script>';
		Frak_Test_Wp::$options['frak_merchant'] = Frak_Test_Wp::merchant_record( array( 'id' => $id ) );

		$script = $this->script();

		$this->assertStringNotContainsString( '</script>', $script );
		$this->assertStringContainsString( '\u003C/script\u003E', $script );
		$this->assertSame( $id, $this->printed_config()['metadata']['merchantId'] );
	}

	private function script(): string {
		Frak_Test_Wp::$inline_scripts = array();
		Frak_Frontend::enqueue_scripts();

		$this->assertCount( 1, Frak_Test_Wp::$inline_scripts );
		return Frak_Test_Wp::$inline_scripts[0];
	}

	/** @return array<string, mixed> */
	private function printed_config(): array {
		$this->assertSame( 1, preg_match( '/\{config:(.*)\}\);$/', $this->script(), $matches ) );
		return json_decode( $matches[1], true, 512, JSON_THROW_ON_ERROR );
	}
}
