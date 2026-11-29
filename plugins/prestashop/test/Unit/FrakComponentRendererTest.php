<?php

declare(strict_types=1);

namespace FrakLabs\PrestaShop\Test\Unit;

use FrakComponentRenderer;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../classes/FrakComponentRenderer.php';

/**
 * Cover the pure helpers exposed by the renderer: the snake_case → camelCase
 * key normaliser used at the Smarty function plugin boundary, and the
 * markup-emitting public methods (which do not hit any PrestaShop runtime).
 */
final class FrakComponentRendererTest extends TestCase
{
    public function testSnakeKeysToCamelCovertsUnderscoredKeys(): void
    {
        $result = FrakComponentRenderer::snakeKeysToCamel([
            'referral_title' => 'Welcome',
            'referral_description' => 'Hi',
            'inapp_cta' => 'Open',
        ]);

        $this->assertSame(
            ['referralTitle' => 'Welcome', 'referralDescription' => 'Hi', 'inappCta' => 'Open'],
            $result
        );
    }

    public function testSnakeKeysToCamelLeavesCamelCaseKeysUntouched(): void
    {
        // Smarty templates that already use camelCase keys (or hook callbacks
        // re-using the helper) should pass through unchanged so the helper is
        // safe to call unconditionally at the boundary.
        $result = FrakComponentRenderer::snakeKeysToCamel([
            'referralTitle' => 'Welcome',
            'placement' => 'home',
        ]);

        $this->assertSame(['referralTitle' => 'Welcome', 'placement' => 'home'], $result);
    }

    public function testSnakeKeysToCamelHandlesEmptyInput(): void
    {
        $this->assertSame([], FrakComponentRenderer::snakeKeysToCamel([]));
    }

    public function testBannerEmitsBareTagWhenNoAttributesSupplied(): void
    {
        $this->assertSame('<frak-banner></frak-banner>', FrakComponentRenderer::banner());
    }

    public function testBannerForwardsKnownAttributesAsKebabCase(): void
    {
        $html = FrakComponentRenderer::banner([
            'placement' => 'home',
            'referralTitle' => 'Welcome back',
        ]);

        $this->assertStringContainsString('placement="home"', $html);
        $this->assertStringContainsString('referral-title="Welcome back"', $html);
    }

    public function testRewardKindIsForwardedByEveryRewardComponent(): void
    {
        $this->assertStringContainsString(
            'reward-kind="subscription"',
            FrakComponentRenderer::shareButton(['rewardKind' => 'subscription'])
        );
        $this->assertStringContainsString(
            'reward-kind="purchase"',
            FrakComponentRenderer::banner(['rewardKind' => 'purchase'])
        );
        $this->assertStringContainsString(
            'reward-kind="purchase"',
            FrakComponentRenderer::postPurchase(['rewardKind' => 'purchase'])
        );
    }

    public function testRewardKindArrivesFromSmartySnakeCaseKey(): void
    {
        $html = FrakComponentRenderer::shareButton(
            FrakComponentRenderer::snakeKeysToCamel(['reward_kind' => 'subscription'])
        );

        $this->assertStringContainsString('reward-kind="subscription"', $html);
    }

    public function testAmbassadorEmitsOnlyClassname(): void
    {
        $this->assertSame('<frak-ambassador></frak-ambassador>', FrakComponentRenderer::ambassador());
        $this->assertSame(
            '<frak-ambassador classname="wide"></frak-ambassador>',
            FrakComponentRenderer::ambassador(['classname' => 'wide', 'placement' => 'home'])
        );
    }

    public function testShareButtonAppliesDefaultBootstrapStyle(): void
    {
        // Default preset is `secondary` so the rendered button picks up
        // Bootstrap styling out of the box on PrestaShop themes.
        $html = FrakComponentRenderer::shareButton(['text' => 'Share']);

        $this->assertStringContainsString('classname="btn btn-secondary"', $html);
        $this->assertStringContainsString('text="Share"', $html);
    }

    public function testShareButtonRespectsExplicitButtonStyleNone(): void
    {
        // `'buttonStyle' => 'none'` opts the merchant out of the default
        // preset entirely — useful when the theme already styles the button
        // through a custom selector.
        $html = FrakComponentRenderer::shareButton([
            'text' => 'Share',
            'buttonStyle' => 'none',
        ]);

        $this->assertStringNotContainsString('classname="btn', $html);
    }

    public function testEmptyAttributesAreOmitted(): void
    {
        // Empty strings / nulls should not produce empty `attr=""` pairs that
        // could confuse the SDK at runtime.
        $html = FrakComponentRenderer::banner([
            'placement' => 'home',
            'referralTitle' => '',
            'inappCta' => null,
        ]);

        $this->assertStringContainsString('placement="home"', $html);
        $this->assertStringNotContainsString('referral-title=""', $html);
        $this->assertStringNotContainsString('inapp-cta=""', $html);
    }

    public function testPurchaseTrackerScriptEmitsTrackPurchaseStatusCall(): void
    {
        // The tracker is emitted independently of the post-purchase component
        // placement so attribution survives the merchant disabling the visible
        // card. The script must be self-contained (no external deps) and
        // resilient to SDK boot-order races (`frak:client` listener fallback).
        $script = FrakComponentRenderer::purchaseTrackerScript([
            'customerId' => '42',
            'orderId' => '999',
            'token' => 'abc_999',
        ]);

        $this->assertStringStartsWith('<script>', $script);
        $this->assertStringContainsString('trackPurchaseStatus', $script);
        $this->assertStringContainsString('"customerId":"42"', $script);
        $this->assertStringContainsString('"orderId":"999"', $script);
        $this->assertStringContainsString('"token":"abc_999"', $script);
        $this->assertStringContainsString('frak:client', $script);
    }

    public function testPurchaseTrackerScriptNeverEmitsAClosingScriptTagFromTheContext(): void
    {
        $script = FrakComponentRenderer::purchaseTrackerScript([
            'customerId' => '42',
            'orderId' => '</script><script>alert(1)</script>',
            'token' => 'abc_999',
        ]);

        $this->assertSame(1, substr_count($script, '</script>'));
        $this->assertStringEndsWith('</script>', $script);
        $this->assertStringContainsString('"orderId":"\u003C/script\u003E\u003Cscript\u003Ealert(1)\u003C/script\u003E"', $script);
    }

    public function testProductsJsonKeepsItsTagsEscapedInTheAttributeAndDecodesBack(): void
    {
        $products = [['name' => '</script><b>Mug & Cup</b>', 'quantity' => 2]];

        $html = FrakComponentRenderer::postPurchase([
            'products' => json_encode($products, FrakComponentRenderer::JSON_FLAGS),
        ]);

        $this->assertSame(1, preg_match('/ products="([^"]*)"/', $html, $match));
        $this->assertStringContainsString('\u003C/script\u003E\u003Cb\u003EMug', $match[1]);
        $this->assertSame($products, json_decode(html_entity_decode($match[1], ENT_QUOTES, 'UTF-8'), true));
    }
}
