# Reward-code claim

A new user opens the wallet, chooses "I have a reward code", types the code from `/install`, and signs up with a passkey. The wallet then holds the referral and any plan rewards attributed to that code.

## Sub-features

- `claim-code-entry` "I have a reward code" opens "Enter your reward code".
- `claim-code-found` validation shows the dialog "Your referral link has been found!" with "Connected to <merchant>".
- `claim-register` passkey sign-up skipping the email step ends on `/wallet`.

## How to get to it (user POV)

- Open `wallet-dev.frak.id/register` (or the app), choose "I have a reward code".

## Driving it with verify-referral.sh

Preconditions: a run dir that holds a reward code or a `/sharing` link.

- **Whole recipe.** `H flow claim-code --from <run>`. Records `created.walletAddresses`; the persona is `claimant-<stamp>`. With a `/sharing` link and no code, it collects the code first.
- **Typing.** Click "Reward code", then `keyboard.type` with a delay; `fill` does not enable "Validate the code".
- **Dialog.** The success popup has no close button: press Escape.
- **Address.** `frak_session_store` in localStorage, `state.session.address`.

## Gotchas

- It creates a wallet on dev and a passkey file per persona; the passkey is the only way back into that wallet.
- It refuses a persona that already has a passkey.
- The code belongs to the share that produced it: claiming it attributes that share's purchases, so claim the code of the share the checkout came through.
