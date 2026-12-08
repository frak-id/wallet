# Frak Wallet components

Those components are meant to be used to interact with the [Frak Wallet](https://wallet.frak.id/).

They are built as [Web Components](https://developer.mozilla.org/en-US/docs/Web/API/Web_components), so you can use them in any web project, no matter the framework you are using.

See the documentation for usage:
 - [Components](https://docs.frak.id/components)
 - [Share Button usage](https://docs.frak.id/components/share-button)
 - [Wallet Button usage](https://docs.frak.id/components/wallet-button)

How it works under the hood: [Under the hood](https://docs.frak.id/wallet-sdk/under-the-hood).

## Setup

Add the following to your HTML file's `<head>`. `sdk.frak.id` is a first-party
pointer with a 5-minute cache, so a release reaches you within minutes; if it
is ever unreachable, `onerror` falls back to jsDelivr's `@latest` tag (a
7-day browser cache, but still your SDK). A preconnect serves only its own
credentials mode: the pointer script and the wallet iframe send credentials
(no `crossorigin`); the jsDelivr `import()` and the backend fetch do not
(`crossorigin`). `loader.js`
re-exports the exact loader the pointer imports, so browsers that follow a
modulepreload's imports (Firefox) download it while the page is still parsing:

```html
<link rel="dns-prefetch" href="https://sdk.frak.id">
<link rel="preconnect" href="https://sdk.frak.id">
<link rel="dns-prefetch" href="https://cdn.jsdelivr.net">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="dns-prefetch" href="https://wallet.frak.id">
<link rel="preconnect" href="https://wallet.frak.id">
<link rel="dns-prefetch" href="https://backend.frak.id">
<link rel="preconnect" href="https://backend.frak.id" crossorigin>
<link rel="modulepreload" href="https://sdk.frak.id/loader.js">
<script
    src="https://sdk.frak.id/components.js"
    defer="defer"
    onerror="var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@frak-labs/components@latest/cdn/components.js';s.defer=true;document.head.appendChild(s)"
></script>
```

## Quick start

Add a minimal configuration:

```javascript
window.FrakSetup = {
    config: {
        metadata: {
            name: "Your App Name",
            merchantId: "00000000-0000-0000-0000-000000000000", // optional
        },
    },
};
```

`merchantId` is optional. Copy it from the Connections page of the [business dashboard](https://business.frak.id); with it, the share button can show its reward sooner on a visitor's first page.

## Sample usage for Share button

Sample code to use share button:

```html
<frak-button-share></frak-button-share>
```

Button with custom text:

```html
<frak-button-share text="Share and earn!"></frak-button-share>
```

Button with custom class:

```html
<frak-button-share classname="button button-primary"></frak-button-share>
```

## Sample usage for Wallet button

Sample code to use wallet button:

```html
<frak-button-wallet></frak-button-wallet>
```

Button with custom class:

```html
<frak-button-wallet classname="button button-primary"></frak-button-wallet>
```

## Sample usage for Open In App button

Sample code to use open in app button:

```html
<frak-open-in-app></frak-open-in-app>
```

Button with custom text:

```html
<frak-open-in-app text="Get the App"></frak-open-in-app>
```

Button with custom class:

```html
<frak-open-in-app classname="button button-primary"></frak-open-in-app>
```

**Note:** This component only renders on mobile devices. On desktop, it returns null.

## Sample usage for Post Purchase

Rendered on the order-confirmation page, it tracks the purchase and offers the buyer the sharing page:

```html
<frak-post-purchase customer-id="1234" order-id="5678" token="checkout-token"></frak-post-purchase>
```

## Sample usage for Banner

A banner that switches between the referral and in-app-browser messages on its own:

```html
<frak-banner></frak-banner>
```

Banner with custom copy:

```html
<frak-banner referral-title="You were referred!" referral-cta="Claim"></frak-banner>
```

## Sample usage for Ambassador page

A full-page referral landing, for a page the merchant dedicates to its ambassador program:

```html
<frak-ambassador></frak-ambassador>
```

With a hero photo and a custom headline (`{REWARD}` is replaced by the reward amount):

```html
<frak-ambassador
    hero-image-url="https://example.com/ambassadors.jpg"
    hero-title="Join our ambassadors and earn {REWARD} per friend."
></frak-ambassador>
```

The page always inherits the surrounding page's fonts. It picks up a brand colour only when the page shows a clear brand button, which a page dedicated to the program usually does not, so set it yourself:

```css
frak-ambassador {
    --frak-amb-accent: #7a3e2b; /* buttons, step numbers and the reward figures */
    --frak-amb-accent-ink: #fff; /* text on the accent */
}
```

The accent is also the text colour of the big reward figures. If your brand colour is light (yellow, pastel), keep it for the buttons and give the figures a readable colour with `--frak-amb-accent-text` (for example `currentColor`, your text colour). On a dark page the component falls back to your text colour for the accent and darkens the card behind the hero reward; to use a brand colour there instead, set a light accent with dark ink, for example `--frak-amb-accent: #d4a017; --frak-amb-accent-ink: #111; --frak-amb-tag-bg: #222;`. No Frak change is needed to set it: use the custom CSS field of your Shopify theme editor, or Additional CSS in WordPress.

## Subscription rewards

A store that sells subscriptions can pay a reward over the life of a subscription instead of once per order. Five components take a `reward-kind` attribute that says which kind of order the page advertises:

```html
<frak-button-share reward-kind="subscription"></frak-button-share>
```

`<frak-button-share>`, `<frak-button-wallet>`, `<frak-banner>`, `<frak-post-purchase>` and `<frak-ambassador>` accept it. The WordPress shortcodes and the Smarty tags call it `reward_kind`.

| Value | Reward shown |
|---|---|
| `subscription` | A subscription campaign when there is one, else the purchase campaigns a subscription checkout also earns |
| `purchase` | Never a subscription campaign |
| unset | The best reward of every campaign |

Any other value is ignored. A `rewardKind` set on the placement in the business dashboard wins over the attribute. The sharing page and the install page the component opens receive the same kind, so they show the reward the button advertised.

A subscription reward is worded as "up to 30 €" ("jusqu’à 30 €"), or "from 10 €" ("à partir de 10 €") when a share of each payment comes on top. A `{REWARD}` text that already says "up to" or "from" right before the placeholder is not doubled.

### Customizing the wording

Text overrides (`I18nConfig`, `sdk.sharingPage.*`, `installCode.*`) can use these variables:

- `{{ estimatedReward }}` is the bare amount; for a plan the SDK adds "up to" or "from" itself, so do not write it before the variable.
- `{{ estimatedRewardPhrase }}` is the amount with that prefix already in the page language. Use it in the plan variants of a key.

A key has a plan variant per i18next context: `key_plan`, `key_plan_product` (the campaign targets given products), `key_plan_min` (a minimum amount applies) and `key_plan_min_product`. On a plan campaign the order is your `key_<context>` override, the bundled `key_<context>` text, then your plain `key` override. So the bundled plan text wins over an override of the plain `key`: to reword a plan campaign, override the `_plan` variant.
