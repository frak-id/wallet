<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class FrakMerchantTest extends TestCase {

	private const RESOLVED_ID = '0a799880-ba54-4276-a734-db8721911bab';

	protected function setUp(): void {
		Frak_Test_Wp::reset();
	}

	public function testGetRecordResolvesOnAMissAndStoresTheRecord(): void {
		$record = Frak_Merchant::get_record();

		$this->assertSame( self::RESOLVED_ID, $record['id'] ?? null );
		$this->assertSame(
			array( 'https://backend.frak.id/user/merchant/resolve?domain=shop.example.com' ),
			Frak_Test_Wp::$remote_calls
		);
		$this->assertSame( self::RESOLVED_ID, Frak_Test_Wp::$options['frak_merchant']['id'] );
	}

	public function testGetRecordReturnsTheCachedRecordWithoutAnyRemoteCall(): void {
		Frak_Test_Wp::$options['frak_merchant'] = Frak_Test_Wp::merchant_record();

		$this->assertSame( '11111111-2222-4333-8444-555555555555', Frak_Merchant::get_id() );
		$this->assertSame( array(), Frak_Test_Wp::$remote_calls );
	}

	public function testGetRecordDropsARecordFromAnotherEnvironmentAndResolvesAgain(): void {
		Frak_Test_Wp::$options['frak_merchant'] = Frak_Test_Wp::merchant_record( array( 'env' => 'dev' ) );

		$this->assertSame( self::RESOLVED_ID, Frak_Merchant::get_id() );
		$this->assertCount( 1, Frak_Test_Wp::$remote_calls );
		$this->assertContains( 'delete_option:frak_merchant', Frak_Test_Wp::$writes );
	}
}
