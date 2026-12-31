export default interface Resources {
  "common": {
    "common": {
      "balance": "Balance",
      "copied": "Copied!"
    },
    "error": {
      "webauthn": {
        "alreadyRegistered": {
          "message": "This device already has a passkey for your account. Try logging in instead.",
          "title": "Already have a passkey"
        },
        "dismiss": "Dismiss",
        "generic": {
          "message": "An error occurred. Please try again.",
          "title": "Something went wrong"
        },
        "login": "Log in",
        "noCredential": {
          "message": "No passkey was found on this device. Create one, or sign in on the device where you registered.",
          "title": "No passkey found"
        },
        "noScreenLock": {
          "message": "Your device needs a screen lock (passcode, PIN, or pattern) to use passkeys. Add one in your settings, then try again.",
          "title": "Screen lock required"
        },
        "notAllowed": {
          "message": "The passkey prompt was closed or timed out before the operation completed.",
          "title": "Authentication cancelled"
        },
        "permissionsPolicy": {
          "message": "A browser extension or security policy blocked the passkey request. Disable your password manager extension for this site, or try a private window.",
          "title": "Passkey blocked"
        },
        "retry": "Try again",
        "syncFailed": {
          "message": "Your phone couldn't complete the passkey step. This is usually a Google Password Manager sync issue on this device - not a problem with your account.",
          "step1": "Open your phone Settings, make sure Google Password Manager is the active passkey provider and that passkey sync is turned on.",
          "step2": "Update Google Play Services, then restart your phone and try again.",
          "step3": "Still stuck? Sign in on another device, or recover your wallet from the settings.",
          "title": "Passkey sync issue"
        },
        "unsupported": {
          "message": "Passkeys can't be used on this device right now. Make sure your passkey provider is set up, or try another device.",
          "title": "Passkeys unavailable"
        },
        "userOperationExecution": {
          "message": "An error occurred while executing the transaction. Please try again.",
          "title": "Transaction failed"
        }
      }
    },
    "mobile-sso": {
      "appNotFound": "Frak Wallet app not found",
      "connecting": "Connecting...",
      "continueInBrowser": "Continue in browser",
      "openWallet": "Open in Frak Wallet",
      "retry": "Connection timed out. Retry?",
      "waiting": "Waiting for wallet app..."
    },
    "mobile-tx": {
      "appNotFound": "Frak Wallet app not found",
      "appNotFoundHint": "Please reinstall the app or try again",
      "explanation": "Approve this transaction in your wallet app",
      "openWallet": "Open wallet to approve",
      "reopenWallet": "Re-open wallet",
      "retry": "Retry",
      "sendTransaction": "Send transaction",
      "timeout": "Approval timed out. Try again?",
      "waiting": "Waiting for approval..."
    },
    "sharing": {
      "btn": {
        "copy": "Copy link",
        "copySuccess": "Link copied!",
        "share": "Share",
        "shareSuccess": "Link shared!"
      },
      "promotion": {
        "christmasTitle": "Christmas special",
        "doubled": "Frak doubles your rewards: {{amount}} instead of {{regular}}, until {{date}}.",
        "doubled_tiered": "Frak doubles your rewards: up to {{amount}} instead of {{regular}}, until {{date}}.",
        "genericTitle": "Special offer",
        "multiplied": "Frak multiplies your rewards by {{multiplier}}: {{amount}} instead of {{regular}}, until {{date}}.",
        "multiplied_tiered": "Frak multiplies your rewards by {{multiplier}}: up to {{amount}} instead of {{regular}}, until {{date}}."
      },
      "text": "Discover this amazing product!",
      "title": "{{productName}} invite link"
    },
    "wallet": {
      "inAppBrowser": {
        "clickToOpen": "Tap to open in your browser.",
        "clipboardAlert": "This browser doesn't support all features needed.\n\nThe link has been copied to your clipboard.\n\nTo continue:\n1. Open Safari\n2. Tap the address bar\n3. Paste and go",
        "clipboardManualAlert": "This browser doesn't support all features needed.\n\nAutomatic copy failed.\n\nCopy this link manually:\n{{url}}\n\nThen:\n1. Open Safari\n2. Tap the address bar\n3. Paste and go",
        "cta": "Open browser",
        "description": "For a better experience, open this page in your default browser.",
        "dismiss": "Dismiss inapp browser warning",
        "title": "Open in your browser",
        "warning": "You're using an embedded browser. Your experience may be degraded. Tap to open in your browser."
      },
      "pairing": {
        "cancel": "Cancel",
        "code": "Check that the code is correct",
        "confirm": "Confirm the code",
        "error": {
          "noCode": "No pairing code provided",
          "notFound": "Pairing request not found or expired",
          "title": "Invalid pairing request"
        },
        "info": {
          "device": "Device",
          "status": "Status",
          "title": "Pairing information"
        },
        "launch": {
          "error": {
            "description": "Something interrupted the pairing. Please try again.",
            "retry": "Try again",
            "title": "Couldn’t connect"
          }
        },
        "list": {
          "createdAt": "Created at",
          "delete": "Delete device",
          "empty": "No connected devices",
          "lastActive": "Last active",
          "origin": "Origin",
          "target": "Target",
          "title": "Connected devices"
        },
        "loading": {
          "title": "Please wait"
        },
        "noCodeNotice": "Confirm this pairing request to continue.",
        "origin": {
          "state": {
            "connecting": "Paired device not online",
            "error": "Connection rejected by the server",
            "idle": "Pairing logic initialisation",
            "paired": "Connected with partner",
            "requests": {
              "connecting": "Open your paired device to proceed to the transaction",
              "paired": "Wait for partner to process signature"
            },
            "retryError": "Error when connecting to the paired device"
          }
        },
        "pendingPairing": {
          "description": "Please authenticate to continue.",
          "dismissLabel": "Dismiss notification",
          "title": "Pairing in progress"
        },
        "reconnect": "Reconnect",
        "refresh": "Retry",
        "refreshCode": "Code:",
        "refreshReason": "Reason:",
        "scanDescription": "Scan this QR code to sign in from your mobile.",
        "signatureRequest": {
          "banner": {
            "cta": "Review",
            "summary": "{{count}} pending request",
            "summary_other": "{{count}} pending requests",
            "title": "Another device is waiting for your signature"
          },
          "buttons": {
            "reject": "Reject",
            "sign": "Sign"
          },
          "description": "A device <strongFrom>{{from}}</strongFrom> is requesting your signature",
          "modal": {
            "counter": "{{current}} / {{total}}"
          },
          "state": {
            "declined": "Declined",
            "error": "Error",
            "idle": "Idle",
            "pending": "Pending",
            "success": "Success",
            "unknown": "Unknown"
          },
          "stateTitle": "Signing state",
          "title": "Signature request"
        },
        "status": {
          "connecting": "Pairing in progress",
          "error": "Connection lost",
          "idle": "Idle",
          "paired": "Paired",
          "retryError": "Reconnecting…"
        },
        "switchPasskey": {
          "confirm": "Switch passkey",
          "description": "This pairing was started with another passkey from your wallet. Switch to it on this device to continue.",
          "title": "Different passkey required"
        },
        "text": "You're about to connect a device to your account.",
        "title": "Confirm device pairing"
      },
      "toastLoading": {
        "dismiss": "Dismiss inapp browser warning",
        "stuck": "Stuck? See the <pLink>Troubleshooting</pLink> section for more information.<br /><br />You can try to <button>cleanup</button>.<br />(this will logout and you will need to redo a login / pairing)"
      }
    }
  },
  "customized": {
    "sdk": {
      "modal": {
        "dismiss": {
          "primaryAction": "Continue browsing"
        },
        "final": {
          "description": "You've successfully completed all the steps.",
          "description_reward": "Check your earnings at any time on [wallet.frak.id](https://wallet.frak.id). You too can share with your friends, all your shares that lead to clicks, registrations or purchases generate new earnings!",
          "description_rewardPlan": "On **{{productName}}**, you receive **{{estimatedRewardPhrase}}** in your wallet as your subscription continues, to use wherever you like.",
          "dismissed": {
            "description": "All good"
          },
          "title": "Success",
          "title_reward": "Gains"
        },
        "login": {
          "description": "Login to your Frak account to get the best experience on **{{productName}}**",
          "description_reward": "{{productName}} pays you directly into your **wallets** for the value you create through actions on this site, such as clicks, registrations or purchases.",
          "description_rewardPlan": "On **{{productName}}**, you receive **{{estimatedRewardPhrase}}** in your wallet as your subscription continues, to use wherever you like.",
          "primaryAction": "Create my account in 30 sec",
          "success": "Connection successful",
          "title": "Connection"
        },
        "sendTransaction": {
          "description": "To complete, authorize this transaction in your wallet. This ensures secure processing.",
          "primaryAction_one": "Send transaction",
          "primaryAction_other": "Send transactions",
          "title": "Transaction"
        },
        "siweAuthenticate": {
          "connectingTo": "Secure connection to {{productName}} ({{domain}})",
          "description": "Please authenticate with your wallet to proceed securely. Your signature confirms your identity.",
          "primaryAction": "Authenticate",
          "title": "Authentication"
        }
      },
      "sharingPage": {
        "card": {
          "amount": "{{estimatedReward}}",
          "amount_noReward": "Share what you love",
          "from": "From",
          "fromAmount": "from {{reward}}",
          "label": "Credited to your account",
          "tagline1": "Earn {{estimatedRewardPhrase}},",
          "tagline1_noReward": "One personal link,",
          "tagline1_tiered": "Earn up to {{estimatedReward}},",
          "tagline2": "on every purchase!",
          "tagline2_noReward": "shared in one click.",
          "tagline2_plan": "spread over the subscription!",
          "tagline2_product": "on selected products!",
          "upTo": "Up to",
          "upToAmount": "up to {{reward}}",
          "upToPercentAmount": "up to {{reward}} of each payment"
        },
        "confirmation": {
          "benefits": {
            "cashout": {
              "description": "Transfer your earnings directly to your bank account in 3 clicks.",
              "title": "Cash out whenever you want"
            },
            "notify": {
              "description": "Receive a notification when a purchase is made thanks to you.",
              "title": "Get notified as soon as you earn"
            },
            "wallet": {
              "description": "No email, no password, no form. Simple, fast and secure.",
              "title": "Your wallet secured in 10 seconds"
            }
          },
          "cardPopupDescription": "A purchase was made through your link. {{estimatedReward}} has been transferred to your wallet.",
          "cardPopupDescription_noReward": "A purchase was made through your link. Install the app to track your purchases.",
          "cardPopupDescription_plan": "A reward from your link is on its way: {{estimatedRewardPhrase}}, released as the subscription continues.",
          "cardPopupTitle": "You just won {{estimatedReward}}! 🎉",
          "cardPopupTitle_noReward": "A friend just bought! 🎉",
          "cardPopupTitle_plan": "Reward unlocked! 🎉",
          "close": "Close",
          "cta": "Collect my {{estimatedReward}}",
          "cta_noReward": "Install the app",
          "cta_plan": "Collect my rewards: {{estimatedRewardPhrase}}",
          "shareAgain": "Share again",
          "subtitle": "Install the Frak app, official partner of {{productName}}, and track your earnings in real time.",
          "subtitle_noReward": "Install the Frak app, official partner of {{productName}}.",
          "title": "Thank you for sharing!\nDon't miss out on your {{estimatedReward}}.",
          "title_noReward": "Thank you for sharing!",
          "title_plan": "Thank you for sharing!\nDon't miss out on your rewards, {{estimatedRewardPhrase}}."
        },
        "dismiss": "Later",
        "faq": {
          "a1": "Anyone can become an ambassador by sharing products through their unique link.",
          "a2": "Your earnings depend on the brand's reward program and the number of purchases made through your link.",
          "a3": "Your earnings are credited as soon as a purchase is confirmed through your sharing link.",
          "a3_plan": "Your first reward is credited once the first payment is confirmed through your sharing link, the next ones as the subscription continues.",
          "a4": "Yes, everyone can create their own sharing link and become an ambassador too.",
          "a5": "Frak enables brands to reward their community for word-of-mouth, in a transparent and decentralized way.",
          "a6": "The amount shown is the maximum reward you can earn. Depending on the brand, your reward may be a fixed amount, a percentage of the purchase, or vary by tier based on the order amount.",
          "a6_noReward": "This brand isn't offering you a reward right now, so there's no amount to show. When a brand does, it can be a fixed amount, a percentage of the purchase, or an amount that varies by tier.",
          "a6_plan": "The amount shown covers the whole subscription. When it says \"up to\", it is the maximum you can earn; when it says \"from\", part of your reward is a share of each payment, so you can earn more. It is released step by step as the subscription continues.",
          "q1": "Who can become an \"ambassador\"?",
          "q2": "How much can I earn?",
          "q3": "When do I get paid?",
          "q4": "Can my friends also become \"ambassadors\"?",
          "q5": "Why do brands use Frak?",
          "q6": "How is my reward calculated?",
          "q6_noReward": "Why is no amount shown?",
          "reward": {
            "percentExample": "e.g. {{reward}} for a {{basket}} order",
            "percentOfBasket": "{{percent}}% of basket",
            "percentOfEligible": "{{percent}}% of eligible products",
            "plan": {
              "by_amount": "Spread over the subscription: the next rewards unlock as it continues.",
              "by_cycle": "Spread over the subscription: each renewal unlocks the next reward.",
              "by_duration": "Spread over the subscription: the next rewards unlock after each period of subscription.",
              "first": "First payment",
              "payment": "Payment {{from}}",
              "payments": "Payments {{from}} to {{to}}",
              "percentOfPayment": "{{percent}}% of the payment",
              "reward": "Reward {{from}}",
              "rewards": "Rewards {{from}} to {{to}}"
            },
            "refereeLabel": "Reward for your referee",
            "referrerLabel": "Reward as an ambassador",
            "tierAndAbove": "{{min}} and above"
          },
          "title": "Frequently asked questions"
        },
        "legal": {
          "help": "Help",
          "privacy": "Privacy notice",
          "terms": "Terms & conditions"
        },
        "products": {
          "label": "Choose one product to share"
        },
        "reward": {
          "tagline": "You earn a reward every time a friend makes a purchase through your link.",
          "tagline_noReward": "There's no reward for you on this brand right now, but your friends can still discover it through your link.",
          "tagline_plan": "You earn a reward when a friend subscribes through your link, then as their subscription continues.",
          "title": "Share with your friends"
        },
        "steps": {
          "1": {
            "description": "A personal link is automatically generated with each share.",
            "title": "Share in 1 click."
          },
          "2": {
            "description": "Every order placed through your link earns you cash.",
            "description_min": "Every order of at least {{minAmount}} placed through your link earns you cash.",
            "description_min_product": "Every qualifying order placed through your link earns you cash.",
            "description_plan": "Your reward is spread over the subscription: the first one comes with the first payment, the next ones as it continues.",
            "description_plan_min": "Your reward is spread over the subscription: the first one comes with the first payment of at least {{minAmount}}, the next ones as it continues.",
            "description_plan_min_product": "Your reward is spread over a qualifying subscription: the first one comes with the first payment of at least {{minAmount}}, the next ones as it continues.",
            "description_plan_product": "Your reward is spread over a qualifying subscription: the first one comes with the first payment, the next ones as it continues.",
            "description_product": "Every qualifying order placed through your link earns you cash.",
            "title": "Earn on every purchase.",
            "title_min_product": "Earn on every purchase of selected products of at least {{minAmount}}.",
            "title_plan": "Earn as the subscription continues.",
            "title_plan_product": "Earn as a subscription to selected products continues.",
            "title_product": "Earn on every purchase of selected products."
          },
          "3": {
            "description": "Install FRAK to collect your earnings.",
            "lockup": "Your earnings will be available {{lockupInDay}} days after the purchase is confirmed.",
            "title": "Collect your earnings in the app."
          }
        }
      }
    }
  },
  "translation": {
    "authent": {
      "create": {
        "alreadyRegistered": "You already have a registered wallet. Click the login button below to log in.",
        "error": "Error during registration, please try again",
        "inProgress": "Wallet creation in progress"
      },
      "sso": {
        "btn": {
          "backToSession": "Back to my wallet",
          "continue": "Continue with my wallet",
          "existing": {
            "create": "Create a new wallet",
            "login": "Use biometrics"
          },
          "new": {
            "create": "Use biometrics",
            "login": "Already have an existing wallet?",
            "phone": "Use a QR code to connect"
          },
          "useAnother": "Use another account"
        },
        "continueDescription": "You'll sign in to <strong>{{productName}}</strong> as <strong>{{address}}</strong>.",
        "description": "Frak does not store any personal or biometric data. By continuing you accept our <conditionsLink>terms</conditionsLink> and our <privacyLink>privacy policy</privacyLink>.",
        "header": {
          "title": "Login with Frak Wallet"
        },
        "pairing": {
          "description": "Scan this QR code to sign in from your mobile.",
          "title": "Sign in with my mobile"
        },
        "previousWallet": "Your wallet: <strong>{{wallet}}</strong>",
        "recover": "Recover wallet from file",
        "redirect": "You will be redirected to {{productName}} in a few seconds.",
        "redirectNow": "Redirect now",
        "subTitle": "to immediately receive your winnings from <pLink>{{productName}}</pLink>.",
        "title": "Create your wallet",
        "title_existing": "Connect to your wallet",
        "title_new": "Create your wallet"
      }
    },
    "biometrics": {
      "confirmAction": "Confirm with {{type}}",
      "error": "Authentication failed. Please try again.",
      "locked": "Wallet Locked",
      "settings": {
        "description": "Require biometric authentication to access your wallet",
        "enable": "Enable biometric lock",
        "notAvailable": "Biometrics not available on this device",
        "timeout": "Lock after",
        "timeout15min": "15 minutes",
        "timeout1min": "1 minute",
        "timeout5min": "5 minutes",
        "timeoutImmediate": "Immediately",
        "title": "Biometric Lock"
      },
      "unlock": "Unlock",
      "unlockReason": "Authenticate to access your wallet",
      "unlockWith": "Use {{type}} to unlock"
    },
    "common": {
      "accountId": "Wallet",
      "added": "added",
      "amountRequired": "Amount is required",
      "at": "at",
      "authenticator": "Authenticator",
      "back": "Back",
      "back-to-wallet": "Back to Wallet",
      "claim": "Claim",
      "claimed": "claimed",
      "clear": "Clear",
      "close": "Close",
      "copyAddress": "Copy address",
      "enterAddress": "Enter address",
      "interactions": "Interactions",
      "logout": "Logout",
      "notifications": "Notifications",
      "or": "or",
      "pending": "pending",
      "refresh": "Refresh",
      "send": "Send",
      "share": "Share",
      "submit": "Submit",
      "to": "To",
      "today": "Today",
      "transactionHash": "Transaction Hash:",
      "transactionLink": "Transaction Link",
      "transactionSuccess": "Transaction Success!",
      "wallet": "Wallet:",
      "walletAddress": "Wallet address:",
      "walletAddressRequired": "Wallet address is required",
      "walletInvalid": "Invalid wallet address",
      "yesterday": "Yesterday"
    },
    "explorer": {
      "card": {
        "until": "Until {{date}}",
        "views_one": "{{count}} view",
        "views_other": "{{count}} views"
      },
      "detail": {
        "close": "Close",
        "earningsAvailability": "Earnings availability",
        "endDateBadge": "Ends {{date}} ({{days}}d)",
        "endsIn": "Ends in {{count}} day",
        "endsIn_other": "Ends in {{count}} days",
        "from": "From {{amount}}",
        "fromInline": "from {{amount}}",
        "immediate": "Immediate",
        "instructions": "Instructions",
        "legal": "<termsLink>{{merchantName}}'s terms and conditions</termsLink> and <termsLink>FRAK's terms and conditions</termsLink> apply.",
        "minPurchase": "Minimum purchase amount",
        "pendingDays": "{{count}} day",
        "pendingDays_other": "{{count}} days",
        "percentOfEligible": "{{percent}}% of eligible products",
        "plan": {
          "availabilityImmediate": "As each reward is earned",
          "availabilityPendingDays_one": "{{count}} day after each reward is earned",
          "availabilityPendingDays_other": "{{count}} days after each reward is earned",
          "minPurchase": "Minimum for the first payment",
          "paymentRange": "Payments {{from}} to {{to}}",
          "rewardRange": "Rewards {{from}} to {{to}}"
        },
        "productScopeNote": "On selected products only",
        "readMore": "Read more",
        "rewardPerReferral": "{{amount}} per referral",
        "rewardPerReferralPlan": "{{amount}} per referral, spread over the subscription",
        "rewardPerReferralPlanPercent": "{{amount}} of each payment",
        "share": "Share",
        "shareAndEarn": "Share and earn",
        "shop": "Shop at {{name}}",
        "startingOn": "Starting on {{date}}",
        "step1Description": "A personal link is automatically generated with each share.",
        "step1Title": "Share a product with your friends",
        "step2Description": "Every order made through your link on {{name}} earns you cash directly in your wallet.",
        "step2DescriptionPlan": "Your reward is spread over the subscription: it starts with the first payment made through your link on {{name}}, then the next ones unlock over time.",
        "step2Title": "Earn {{amount}} for every purchase you help generate",
        "step2TitlePlan": "Earn {{amount}} for every subscription you help start",
        "step2TitlePlanPercent": "Earn {{amount}} of each payment for every subscription you help start",
        "step3Description": "In one click, transfer your earnings to your bank account.",
        "step3Title": "Collect your earnings in your wallet",
        "tierAndAbove": "{{min}} and above",
        "upTo": "Up to {{amount}}",
        "upToInline": "up to {{amount}}"
      },
      "empty": {
        "description": "New offers are coming soon. Check back later!",
        "title": "No offers available"
      },
      "offer": {
        "purchase": "{{amount}} cashback",
        "purchasePlan": "{{amount}} cashback, spread over your subscription",
        "purchasePlanPercent": "{{amount}} cashback on each payment of your subscription",
        "welcomeBonusNote": "Paid into your wallet after your first purchase at {{name}}.",
        "welcomeBonusOnlyNote": "Paid into your wallet after your first purchase at {{name}}."
      },
      "pageTitle": "Explorer",
      "promotion": {
        "christmasTitle": "Christmas special",
        "doubled": "Frak doubles all your earnings",
        "genericTitle": "Special offer",
        "multiplied": "Frak multiplies your earnings by {{multiplier}}",
        "purchase": "Up to {{amount}} cashback (instead of {{regular}}) on your purchases at {{name}}.",
        "share": "{{amount}} per referral (instead of {{regular}}).",
        "validUntil": "Offer valid until {{date}}",
        "welcome": "A unique chance to discover {{name}}: up to {{amount}} cashback (instead of {{regular}}) paid into your wallet on your very first purchase at {{name}}."
      },
      "rewardList": {
        "friend": "Referral cashback",
        "friendNote": "Paid into your wallet after your purchase at {{name}}, thanks to the friend who referred you.",
        "planNote": "Paid into your wallet step by step, as your subscription at {{name}} goes on.",
        "share": "Referrals",
        "shareNote": "Paid for every purchase a friend makes through your link.",
        "sharePlanNote": "Paid step by step, as the subscription of a friend who joined through your link goes on.",
        "standard": "Cashback",
        "standardNote": "Paid into your wallet after your purchase at {{name}}.",
        "welcome": "Welcome cashback"
      },
      "rewardTable": {
        "below": "Under {{max}}",
        "cashback": "Cashback",
        "eligibleProducts": "Eligible products",
        "everyPurchase": "Every purchase",
        "friend": "Your friend",
        "friendBasket": "Your friend's basket",
        "friendItems": "Items your friend buys",
        "friendSubscription": "Your friend's subscription",
        "items": {
          "exactly_one": "{{count}} item",
          "exactly_other": "{{count}} items",
          "orMore_one": "{{count}} item or more",
          "orMore_other": "{{count}} items or more",
          "range": "{{min}}–{{max}} items",
          "upTo_one": "Up to {{count}} item",
          "upTo_other": "Up to {{count}} items"
        },
        "percent": "{{percent}}%",
        "welcomeBonus": "Welcome bonus",
        "you": "You",
        "yourBasket": "Your basket",
        "yourItems": "Items you buy",
        "yourSubscription": "Your subscription"
      },
      "sort": {
        "apply": "Apply",
        "expiring": "Ending soonest",
        "open": "Sort",
        "openActive": "Sort ({{sort}})",
        "popular": "Most popular",
        "recent": "Most recent",
        "recommended": "Recommended",
        "reward": "Highest reward",
        "title": "Sort by",
        "views": "Most viewed"
      }
    },
    "favorites": {
      "add": "Add to favorites",
      "empty": {
        "description": "Tap the heart on a brand to find it here.",
        "title": "No favorites yet"
      },
      "error": {
        "description": "Something went wrong while loading your favorite brands. Please try again.",
        "retry": "Try again",
        "title": "Couldn't load your favorites"
      },
      "pageTitle": "My favorite brands",
      "remove": "Remove from favorites",
      "unavailable": {
        "description": "We couldn't find your favorite brands in the current list. They may no longer be available.",
        "title": "Favorites unavailable"
      }
    },
    "game": {
      "card": {
        "ariaLabel": "Frak Game: {{prize}}, {{tickets}}",
        "drawn": "You were drawn!",
        "drawnAriaLabel": "Frak Game: you were drawn for {{prize}}",
        "endedAriaLabel": "Frak Game of {{date}}: {{outcome}}",
        "gained_one": "{{count}} ticket since your last visit",
        "gained_other": "{{count}} tickets since your last visit",
        "label": "Frak Game",
        "statusAllDone": "Boost your chances of winning",
        "statusDetails": "See the details",
        "statusJoin": "Join the game",
        "statusResult": "See the result",
        "ticket_one": "ticket",
        "ticket_other": "tickets",
        "toWin": "to win in the draw",
        "yourTicket": "Your ticket"
      },
      "history": {
        "gameOf": "{{date}} game",
        "notCounted": "0 tickets counted",
        "ticketsOf_one": "{{count}} ticket out of {{total}}",
        "ticketsOf_other": "{{count}} tickets out of {{total}}",
        "tickets_one": "{{count}} ticket",
        "tickets_other": "{{count}} tickets",
        "title": "Past games"
      },
      "join": {
        "description": "Enter the game code from our Instagram stories, or a friend's code, to take part.",
        "findCode": "Find the code on Instagram",
        "firstTicket": "1st ticket on us",
        "hero": {
          "title": "Your ticket is waiting"
        },
        "label": "Game code or friend's code",
        "submit": "Join",
        "title": "Join the game"
      },
      "loading": "Loading the game…",
      "page": {
        "error": "Couldn't load the game.",
        "hero": {
          "countdownDays": "Ends in {{days}} d {{hours}} h",
          "countdownHours": "Ends in {{hours}} h {{minutes}} min",
          "gain": "+{{amount}} {{source}}",
          "keepGoing": "The more friends you bring to the app, the better your chances to win {{prize}}!",
          "label": "Your tickets in the draw",
          "labelPending": "Your pending tickets",
          "since": "Since your last visit: {{gains}}",
          "sources": {
            "brandShare": "friend from a brand",
            "instagramCertified": "connected Instagram",
            "join": "joining the game",
            "purchase": "brand purchase",
            "referredPurchase": "friend's purchase",
            "referredSignup": "friend signed up"
          },
          "subtitleNone_one": "Connect your Instagram and follow @frak_fr so it counts in the draw",
          "subtitleNone_other": "Connect your Instagram and follow @frak_fr so they count in the draw",
          "subtitleNotFollowing_one": "Follow @frak_fr again so it counts in the draw",
          "subtitleNotFollowing_other": "Follow @frak_fr again so they count in the draw",
          "unlocked_one": "Your ticket is unlocked",
          "unlocked_other": "Your {{count}} tickets are unlocked"
        },
        "intro": "Complete missions, collect tickets and try to win {{prize}} in the draw!",
        "missions": {
          "earned_one": "{{count}} ticket earned so far",
          "earned_other": "{{count}} tickets earned so far",
          "friend": {
            "hint": "Share it with as many friends as you can.",
            "hintEarned": "{{parts}}. Invite another one.",
            "title": "Get friends on the app",
            "viaBrand": "{{count}} via a brand",
            "withCode": "{{count}} with your code"
          },
          "instagram": {
            "certified": {
              "hint": "You follow @frak_fr, your tickets count.",
              "title": "Instagram connected"
            },
            "declared": {
              "hint_one": "Your tickets count. Connect it for {{count}} more ticket, or you'll have to do it within 24 h if you're drawn.",
              "hint_other": "Your tickets count. Connect it for {{count}} more tickets, or you'll have to do it within 24 h if you're drawn.",
              "title": "Connect your Instagram"
            },
            "none": {
              "hint": "Follow @frak_fr.",
              "title": "Join us on Instagram"
            },
            "notFollowing": {
              "hint": "Your Instagram stays connected. Follow @frak_fr again and your tickets count right away.",
              "title": "Follow @frak_fr again"
            }
          },
          "join": {
            "hint": "Done, welcome!",
            "title": "Join the game"
          },
          "purchase": {
            "friends_one": "{{count}} purchase by a friend",
            "friends_other": "{{count}} purchases by friends",
            "hint": "Your purchases, or those of friends you invited, earn you tickets.",
            "hintEarned": "{{parts}}. Each purchase adds {{amount}}.",
            "own_one": "{{count}} purchase of yours",
            "own_other": "{{count}} purchases of yours",
            "title": "Treat yourself!"
          },
          "rewardPerFriend_one": "+{{count}} ticket / friend",
          "rewardPerFriend_other": "+{{count}} tickets / friend",
          "rewardPerPurchase_one": "+{{count}} ticket / purchase",
          "rewardPerPurchase_other": "+{{count}} tickets / purchase",
          "reward_one": "+{{count}} ticket",
          "reward_other": "+{{count}} tickets",
          "title": "Missions"
        },
        "none": {
          "description": "The next game will be announced on Instagram.",
          "title": "No game right now"
        },
        "openGame": "Current game",
        "retry": "Try again",
        "title": "Frak Game"
      },
      "prizeToWin": "{{prize}} to win in the draw",
      "result": {
        "badge": {
          "drawing": "Drawing",
          "lost": "Not won",
          "noWinner": "No winner",
          "pendingVerification": "To confirm",
          "won": "Won"
        },
        "discarded": "Your tickets didn't count: you weren't following @frak_fr at draw time.",
        "discardedNotLinked": "Your tickets didn't count: you hadn't added your Instagram at draw time.",
        "drawing": {
          "description": "The game is over. The winner will be announced very soon.",
          "title": "Draw in progress"
        },
        "endedAt": "Game ended",
        "hero": {
          "deadline": "Before {{date}}",
          "discarded": "Your tickets weren't in the draw.",
          "drawingOf_one": "Your ticket out of {{total}} is in the draw. The winner will be announced very soon.",
          "drawingOf_other": "Your {{tickets}} tickets out of {{total}} are in the draw. The winner will be announced very soon.",
          "drawing_one": "Your ticket is in the draw. The winner will be announced very soon.",
          "drawing_other": "Your {{tickets}} tickets are in the draw. The winner will be announced very soon.",
          "lostOf_one": "Your ticket out of {{total}} wasn't drawn.",
          "lostOf_other": "Your {{tickets}} tickets out of {{total}} weren't drawn.",
          "lost_one": "Your ticket wasn't drawn.",
          "lost_other": "Your {{tickets}} tickets weren't drawn.",
          "next": "The next game will be announced on Instagram",
          "pendingVerification": "Connect your Instagram and follow @frak_fr to receive your {{prize}}. Otherwise, another winner is drawn.",
          "record": {
            "first_one": "First game: {{tickets}} ticket, your record to beat",
            "first_other": "First game: {{tickets}} tickets, your record to beat",
            "held_one": "Your record: {{tickets}} ticket, in the {{date}} game",
            "held_other": "Your record: {{tickets}} tickets, in the {{date}} game",
            "new_one": "New record: {{tickets}} ticket",
            "new_other": "New record: {{tickets}} tickets",
            "tied_one": "Record tied: {{tickets}} ticket, like the {{date}} game",
            "tied_other": "Record tied: {{tickets}} tickets, like the {{date}} game"
          },
          "timeLeftHours": "Only {{hours}} h {{minutes}} min left",
          "timeLeftMinutes": "Only {{minutes}} min left"
        },
        "lost": {
          "description": "Your ticket wasn't drawn. Try your luck in the next game!",
          "title": "Not this time"
        },
        "myTickets": "Your tickets",
        "noWinner": {
          "description": "No ticket could be drawn for this game.",
          "title": "No winner"
        },
        "participants": "Players",
        "pendingVerification": {
          "cta": "Connect my Instagram",
          "description": "Connect your Instagram and follow @frak_fr before {{date}} to receive your prize. Otherwise, another winner is drawn.",
          "title": "You were drawn!"
        },
        "prize": "Prize",
        "sources": {
          "brandShare": "Friends reached through your brand shares",
          "instagramCertified": "Connected Instagram",
          "join": "Joining the game",
          "purchase": "Your purchases",
          "referredPurchase": "Your friends' purchases",
          "referredSignup": "Friends who signed up with your code",
          "title": "Where your tickets came from"
        },
        "totalTickets": "Tickets in the draw",
        "verify": {
          "link": "Check the draw",
          "pid": "Your id in the draw: {{pid}}"
        },
        "won": {
          "cta": "See my prize",
          "description": "Your ticket was drawn. Your prize is on its way to your wallet.",
          "title": "You won {{prize}}!"
        }
      },
      "win": {
        "close": "Close",
        "cta": "See my prize",
        "description": "Your ticket was drawn. Your {{prize}} is on its way to your wallet.",
        "title": "You won the Frak Game!"
      }
    },
    "gameDraw": {
      "error": {
        "description": "Check your connection, then try again.",
        "retry": "Try again",
        "title": "Could not load the draw"
      },
      "how": {
        "freeze": "When the game ends, we freeze the list of tickets and publish its fingerprint.",
        "random": "A public random number (drand) is chosen in advance. It is emitted later: nobody knows it before, not even Frak.",
        "rank": "That number ranks the participants: the more tickets you have, the better your chance of being ahead.",
        "title": "How the draw works",
        "winner": "The first in the ranking wins if they have connected their Instagram and follow @frak_fr; if not, they have 24 h to do so. A player can also be rejected (fraud, not eligible…). Either way, it goes to the next one."
      },
      "invalid": {
        "description": "This link does not lead to a draw. Open it from your game result.",
        "title": "Invalid draw link"
      },
      "links": {
        "drand": "See the random number at drand",
        "raw": "See the raw data"
      },
      "loading": "Loading the draw…",
      "me": {
        "ahead_one": "The player ranked before you was rejected.",
        "ahead_other": "The {{count}} players ranked before you were rejected.",
        "chance": "Your chances",
        "copied": "Copied",
        "copyLabel": "Copy your full id",
        "notFound": "Your id is not in this draw. Either you did not play, or your tickets were not counted.",
        "pid": "Your id",
        "rank": "Your place in the ranking",
        "rankValue": "#{{rank}}",
        "rejected": "You were drawn, but you were rejected.",
        "tickets": "Your tickets",
        "title": "You in the draw",
        "won": "You won!"
      },
      "notDrawn": {
        "description": "The list of tickets is not frozen yet. Come back after the game ends.",
        "title": "No draw yet"
      },
      "phase": {
        "checking": "The draw has happened. We are checking the winner.",
        "confirmed": "The winner is confirmed.",
        "drawing": "The draw is in progress. The result arrives in a few minutes.",
        "noWinner": "No winner for this game.",
        "scheduled": "The draw takes place on {{date}}."
      },
      "rejection": {
        "introConfirmed_one": "{{count}} player drawn before the winner was rejected.",
        "introConfirmed_other": "{{count}} players drawn before the winner were rejected.",
        "introNoWinner_one": "{{count}} drawn player was rejected.",
        "introNoWinner_other": "{{count}} drawn players were rejected.",
        "introPending_one": "{{count}} drawn player has been rejected so far.",
        "introPending_other": "{{count}} drawn players have been rejected so far.",
        "label": "#{{rank}} · {{pid}}",
        "labelYou": "#{{rank}} · {{pid}} (you)",
        "reason": {
          "fraud": "Fraud",
          "ineligible": "Not eligible",
          "not_following_at_review": "No longer following @frak_fr",
          "not_verified_in_time": "Instagram not certified in time",
          "unreachable": "Unreachable"
        },
        "self": "Rejected",
        "title": "Rejected players"
      },
      "summary": {
        "frozenAt": "List frozen on",
        "participants": "Participants",
        "payout": "Prize",
        "payoutPaid": "Paid",
        "payoutPending": "Being paid",
        "random": "Random number (drand)",
        "randomAt": "Emitted on",
        "randomDue": "Due on",
        "randomRound": "Round {{round}}",
        "title": "The draw in numbers",
        "totalTickets": "Tickets in the draw",
        "winner": "Winner",
        "winnerNobody": "Nobody",
        "winnerNone": "Not known yet"
      },
      "title": "Frak Game draw"
    },
    "instagram": {
      "certify": {
        "checkAgain": "Check again",
        "checkError": "Couldn't check your Instagram account right now. Try again in a moment.",
        "codeLabel": "Your code",
        "copied": "Copied",
        "copy": "Copy the code",
        "error": "Couldn't get your code. Try again in a moment.",
        "hint": "The button copies your code and opens the chat with @frak_fr: paste it and send it.",
        "notYet": "Nothing yet. Check that you sent {{code}} to @frak_fr.",
        "open": "Send my code on Instagram",
        "perks": "+1 ticket in every game, and your welcome reward unlocked.",
        "title": "Connect your Instagram",
        "unavailable": "Connecting isn't available yet. Add your @ for now.",
        "waiting": "Checking for your message…"
      },
      "declare": {
        "badge": "Unconfirmed",
        "cancel": "Cancel",
        "change": "Change",
        "counting": "Your tickets count. If you're drawn, you'll have 24 h to connect this account.",
        "description": "Your tickets count right away. If you're drawn, you'll have 24 h to connect this account.",
        "editTitle": "Change account",
        "error": "Couldn't save your account. Try again.",
        "invalid": "That isn't a valid Instagram account.",
        "label": "Your Instagram account",
        "open": "Not now? Just add your @",
        "placeholder": "@your_account",
        "remove": "Remove",
        "removeError": "Couldn't remove your account. Try again.",
        "submit": "Save",
        "title": "Add your Instagram @"
      },
      "error": "Couldn't load your Instagram account.",
      "linked": {
        "badge": "Connected",
        "checkAgain": "Check again",
        "counting": "All set, your tickets count in the draw. As long as you follow @frak_fr, you get 1 bonus ticket in every Frak Game.",
        "done": "Done",
        "follow": "Follow @frak_fr",
        "notFollowing": "Last step: follow @frak_fr so your tickets count.",
        "stillNotFollowing": "We still don't see you following @frak_fr. If you just followed, wait a few seconds and try again."
      },
      "mobileOnly": "Open this page on your phone: Instagram messages only open in the Instagram app.",
      "profile": {
        "label": "Instagram",
        "notFollowing": "Not following",
        "notLinked": "Not connected"
      },
      "retry": "Try again",
      "title": "Your Instagram"
    },
    "installCode": {
      "codeCopied": "Reward code copied!",
      "codelessDescription": "Download the app and log in to claim your rewards.",
      "codelessTitle": "Don't lose your {{estimatedReward}}!",
      "codelessTitle_noReward": "One last step!",
      "codelessTitle_plan": "Don't lose your rewards, {{estimatedRewardPhrase}}!",
      "copyCode": "Copy the code",
      "description": "Paste it when opening the app. It will let you claim your rewards once logged in.",
      "description_plan": "Paste it when opening the app. It will let you claim your rewards once logged in, as the subscription continues.",
      "dismiss": "Close",
      "download": "Download the app",
      "infoDescription": "When opening the app, tap <1>\"I have a reward code\"</1>.",
      "infoTitle": "Code valid for 3 days",
      "installedCodeToggle": "Or enter this code manually",
      "installedHeadline": "You're all set. Open the app to claim {{estimatedReward}}.",
      "installedHeadline_noReward": "You're all set. Open the app to continue.",
      "installedHeadline_plan": "You're all set. Open the app to earn {{estimatedRewardPhrase}}, spread over the subscription.",
      "installedMerchant": "Connected to {{merchantName}}",
      "loading": "Generating your reward code...",
      "openWallet": "Open Frak & claim {{estimatedReward}}",
      "openWalletCta": "Open my wallet",
      "openWallet_noReward": "Open Frak",
      "openWallet_plan": "Open Frak & earn {{estimatedRewardPhrase}}",
      "pendingCodelessTitle": "Your {{amount}} is waiting",
      "pendingDaysLeft": "{{days}} days left",
      "pendingExpiresToday": "Expires today",
      "pendingOneDayLeft": "1 day left",
      "pendingTitle": "Your {{amount}} is waiting\nCopy your reward code",
      "processing": "Setting up your wallet...",
      "processingDone": "Your wallet is ready",
      "referral": {
        "codeCopied": "Referral code copied!",
        "description": "Sign up with this code to earn cashback on your purchases at partner brands.",
        "manualEntry": "Referral code to enter at sign-up",
        "openApp": "I already have the app",
        "openBrowser": "Open in the browser",
        "openBrowserHint": "Otherwise: ⋯ at the top right → Open in external browser",
        "title": "You're invited to Frak"
      },
      "title": "Don't lose your {{estimatedReward}}!\nCopy your reward code",
      "title_noReward": "One last step!\nCopy your reward code",
      "title_plan": "Don't lose your rewards, {{estimatedRewardPhrase}}!\nCopy your reward code"
    },
    "monerium": {
      "account": "Monerium Account",
      "bankFlow": {
        "blocked": {
          "cta": "Open Monerium",
          "description": "Monerium couldn't verify this account. Open Monerium to see why and what you can do next.",
          "title": "Verification not completed"
        },
        "info": {
          "cta": "Accept and continue",
          "description": "To transfer your earnings to your bank account, you need to complete your secure payment account setup.",
          "feature1Description": "To secure your account and verify that you are the rightful owner of the earnings.",
          "feature1Title": "Verify your identity",
          "feature2Description": "To receive your earnings directly into your bank account.",
          "feature2Title": "Add your IBAN",
          "feature3Description": "Your transactions are protected and comply with current security standards.",
          "feature3Title": "Secure your transfers",
          "redirectNotice": "You will be redirected to our financial partner, Monerium, to:",
          "secondaryCta": "I already have a Monerium account",
          "title": "Complete your account to claim your earnings."
        },
        "kyc": {
          "cta": "Continue on Monerium",
          "description": "Your account is created but not complete yet. Finish the steps on Monerium to transfer your earnings.",
          "featureDescription": "To secure your account and confirm that you are the rightful owner of the earnings, we use a financial partner, Monerium.",
          "featureTitle": "Verify your identity",
          "notice": "You'll come back to Frak Wallet automatically when you're done.",
          "title": "Finish setting up your Monerium account"
        },
        "link": {
          "cta": "Link my account",
          "description": "Your wallet is not yet connected to your Monerium account, connect it to transfer your earnings.",
          "featureDescription": "To fully use your wallet, we need to link your account.",
          "featureTitle": "Link your Monerium account to your wallet",
          "title": "Link your wallet"
        },
        "linking": {
          "checkAgain": "Check again",
          "description": "Monerium is linking your wallet to your account. It usually only takes a moment.",
          "title": "Linking your wallet"
        },
        "loadError": {
          "description": "We couldn't get the status of your Monerium account. Please try again.",
          "retry": "Try again",
          "title": "Couldn't load your account"
        },
        "reconnect": {
          "cta": "Reconnect",
          "description": "Your Monerium session has expired. Reconnect to keep transferring your earnings.",
          "title": "Reconnect your Monerium account"
        },
        "success": {
          "cta": "Transfer my earnings",
          "description": "Your account is ready. You can now transfer your earnings to your bank account with ease.",
          "title": "You can now transfer your earnings 🎉"
        },
        "transfer": {
          "amount": {
            "aboveMax": "Transfers of {{max}}€ or more to someone else aren't supported yet. Send it to your own account instead.",
            "continue": "Continue",
            "ibanEmpty": "No IBAN saved",
            "ibanLabel": "IBAN",
            "insufficientBalance": "Insufficient balance",
            "modify": "Edit",
            "ownUnavailable": "Sending to your own account needs a verified Monerium profile. Pick another IBAN.",
            "title": "Amount to transfer",
            "totalBalance": "Total balance: {{amount}}",
            "walletLabel": "Frak Wallet"
          },
          "ibanManager": {
            "addNew": "Add an IBAN",
            "countryLabel": "Beneficiary country",
            "countryPlaceholder": "Select a country",
            "empty": "No IBAN saved. Add one to get started.",
            "firstNameLabel": "First name",
            "firstNamePlaceholder": "e.g. John",
            "ibanInvalid": "This IBAN isn't valid",
            "ibanLabel": "IBAN",
            "ibanPlaceholder": "FR76...",
            "lastNameLabel": "Last name",
            "lastNamePlaceholder": "e.g. Doe",
            "nameInvalid": "Enter at least {{min}} characters",
            "ownAccountLabel": "My account",
            "ownToggle": "This is my own account",
            "ownToggleDescription": "No name needed, and no amount limit.",
            "pseudoLabel": "Pseudo / note",
            "pseudoPlaceholder": "Defaults to first + last name",
            "remove": "Remove {{name}}",
            "save": "Save",
            "title": "Manage my IBANs"
          },
          "recap": {
            "addNote": "Add a note",
            "amountLabel": "Amount",
            "beneficiaryIban": "IBAN {{iban}}",
            "beneficiaryLabel": "Beneficiary",
            "cancel": "Cancel",
            "confirm": "Confirm transfer",
            "memoInvalid": "The note must be between {{min}} and {{max}} characters.",
            "title": "Summary",
            "warning": "Once confirmed, this operation cannot be cancelled"
          },
          "success": {
            "description": "Your transfer is on its way. You can follow it in your history.",
            "title": "Your transfer request of {{amount}} has been received"
          }
        },
        "verification": {
          "checkAgain": "Check again",
          "description": "Monerium is reviewing your identity. This can take from a few minutes to a couple of days.",
          "pushCta": "Notify me",
          "pushDescription": "We'll send you a notification as soon as your account is verified.",
          "pushTitle": "Get notified",
          "title": "Verification in progress"
        }
      },
      "callback": {
        "cancelledDescription": "You can reconnect to Monerium whenever you're ready.",
        "cancelledTitle": "Connection cancelled",
        "errorDescription": "Something went wrong while connecting to Monerium. Please try again in a moment.",
        "errorTitle": "Connection failed",
        "expiredDescription": "This sign-in took too long or was already used. Please start again.",
        "expiredTitle": "Link expired",
        "tryAgain": "Try again"
      },
      "completeSetup": "Complete setup",
      "connect": "Connect",
      "disconnect": "Disconnect",
      "disconnectConfirm": {
        "cancel": "Cancel",
        "confirm": "Disconnect",
        "description": "You will need to sign in to Monerium again to transfer your earnings.",
        "title": "Disconnect Monerium?"
      },
      "errors": {
        "amountLimit": "This amount is above the limit for transfers to someone else. Send it to your own account instead.",
        "authStateInvalid": "This sign-in link has expired. Please start again.",
        "cancelled": "Signature cancelled. Nothing was sent.",
        "generic": "Something went wrong. Please try again.",
        "invalidAmount": "Enter a valid amount.",
        "invalidCounterpart": "Check the recipient's name and country.",
        "invalidIban": "This IBAN isn't valid.",
        "invalidMemo": "The note is too short or too long.",
        "invalidMessage": "The transfer couldn't be confirmed. Please try again.",
        "linkRejected": "Monerium refused to link this wallet. Please try again or contact support.",
        "messageExpired": "The confirmation expired. Please try again.",
        "network": "We couldn't reach the server. Check your connection and try again.",
        "notConnected": "Your Monerium account isn't connected yet.",
        "orderRejected": "Monerium rejected this transfer. Check the details and try again.",
        "profileNotApproved": "Your Monerium profile isn't verified yet.",
        "reauthRequired": "Your Monerium session has expired. Reconnect to continue.",
        "siweRejected": "Monerium couldn't confirm your wallet. Sign in on Monerium instead.",
        "siweUnavailable": "Quick reconnect isn't available right now. Sign in on Monerium instead.",
        "tokenExchangeFailed": "Monerium didn't accept the connection. Please try again.",
        "upstreamUnavailable": "Monerium is temporarily unavailable. Please try again in a few minutes.",
        "walletNotLinked": "This wallet isn't linked to your Monerium account yet."
      },
      "order": {
        "detail": {
          "bank": "Bank",
          "from": "From",
          "noNote": "Sent with no note",
          "to": "To",
          "transaction": "Transaction",
          "walletName": "Frak Labs"
        },
        "kind": {
          "issue": "IBAN **** -> Frak Labs",
          "redeem": "Frak Labs -> IBAN ****"
        },
        "state": {
          "pending": "Processing",
          "placed": "Order placed",
          "processed": "Completed",
          "rejected": "Rejected"
        }
      },
      "reconnect": "Reconnect"
    },
    "onboarding": {
      "activateSecureSpace": "Activate my secure space",
      "alreadyHaveAccount": "Already have an account?",
      "continue": "Continue",
      "email": {
        "alreadyUsed": {
          "description": "{{email}} is already linked to a wallet. Log in with biometrics to access it, or recover your wallet if you can no longer log in.",
          "login": "Log in with biometrics",
          "recover": "Recover my wallet",
          "title": "You already have a wallet"
        },
        "checkError": "Unable to verify this email right now. Please try again.",
        "clearAriaLabel": "Clear email address",
        "continue": "Continue",
        "description": "Your email is only used to recover your account if you lose access. It will never be used to send you unsolicited messages. You can add it later from your wallet.",
        "label": "Email",
        "placeholder": "your.email@gmail.com",
        "title": "Enter your email address"
      },
      "game": {
        "bonus": {
          "description": "It unlocks as soon as you connect your Instagram, or with your first reward from a partner brand.",
          "pending": "Pending",
          "title": "Your {{reward}} bonus"
        },
        "reward": {
          "bonusTitle": "Code applied, your reward is waiting!",
          "description": "Your reward is pending. It unlocks as soon as you connect your Instagram, or with your first reward from a partner brand.",
          "descriptionJoinOnly": "Your first ticket is in. Collect more before the game ends for a chance to win the prize.",
          "game": {
            "endsAt": "Until {{date}}",
            "sponsor": "Offered by {{name}}"
          },
          "title": "You're in the game!"
        }
      },
      "keypass": {
        "description": "A secure key is saved in your password manager to quickly log in via biometrics.",
        "existingAccount": {
          "button": "Log in",
          "description": "You already have an account. Log in with your passkey to access your wallet.",
          "title": "Welcome back!"
        },
        "title": "Secure your account",
        "unsupported": {
          "button": "Log in another way",
          "description": "Your browser does not support biometric authentication. Log in another way to access your wallet.",
          "title": "Browser not compatible"
        }
      },
      "notification": {
        "description": "Get notified as soon as money is credited to your wallet.",
        "enable": "Yes, notify me",
        "title": "Don't miss any reward!"
      },
      "referral": {
        "appliedToast": "Referral code applied",
        "description": "Got a creator code? Enter it here.",
        "label": "Referral code",
        "paste": "Paste",
        "placeholder": "Ex: LOLA10",
        "submitCta": "Apply code",
        "title": "Add a referral code"
      },
      "rewardCode": "I have a reward code",
      "skipStep": "Later",
      "start": "Get started",
      "steps": {
        "one": {
          "description": "Share your favorites and earn money for every purchase you help generate.",
          "title": "Earn money by recommending"
        },
        "three": {
          "description": "No forms, no paperwork. Your wallet is ready to receive your earnings, instantly.",
          "title": "Activate your secure space in 10 sec"
        },
        "two": {
          "description": "Track your earnings and transfer them to your bank account whenever you want.",
          "title": "Your earnings in real time"
        }
      },
      "welcome": {
        "button": "Get started",
        "description": "Let's go! Explore our partner brands, recommend your favorites and turn your influence into earnings.",
        "descriptionHighlight": "Your earnings are secure and accessible at any time.",
        "legal": "By continuing, you accept our <termsLink>Terms of Use</termsLink> and our <privacyLink>Privacy Policy</privacyLink>",
        "title": "Welcome to your wallet"
      }
    },
    "pendingActions": {
      "walletAlreadyLinked": {
        "message": "This referral link is already linked to another wallet.",
        "title": "Referral link already claimed"
      }
    },
    "reward": {
      "detail": {
        "creditedOn": "Credited on",
        "description": "Reward detail",
        "earnedDate": "Earned on",
        "estimatedValidation": "Estimated validation",
        "generatedDate": "Purchase generated on",
        "generatedOn": "Generated on {{date}} · {{time}}",
        "lockedExplanation": "Unlocks as soon as you connect your Instagram and follow @frak_fr, or with your first reward from a partner brand.",
        "lockedOnFriendExplanation": "Unlocks as soon as your friend connects their Instagram and follows @frak_fr, or with their first reward from a partner brand.",
        "pendingDisclaimer": "This reward will be available once the purchase is confirmed by the brand.",
        "pendingValidation": "Pending brand validation",
        "purchaseDate": "Purchase date",
        "purchaseMadeOn": "Purchase made on {{date}} at {{time}}",
        "rewardGenerated": "Reward generated",
        "title": "Reward detail",
        "toCollect": "To collect",
        "updatedAt": "Updated on {{date}} · {{time}}"
      },
      "frakBonus": {
        "detailDescription": "Frak passed its referrer reward to you on your first purchase at {{merchant}}, as a welcome to Frak.",
        "detailTitle": "Your welcome bonus",
        "label": "Welcome bonus"
      },
      "gamePrize": {
        "detailDescription": "Your ticket was drawn when the game ended. The prize is on its way to your wallet.",
        "detailTitle": "You won the Frak Game",
        "label": "Draw prize"
      },
      "history": {
        "discover": "Discover offers",
        "emptyDescription": "Explore offers and recommend your favorite products to friends to earn money.",
        "emptyTitle": "Ready to earn money?",
        "seeAll": "See all",
        "stats": {
          "totalEarnings": "Total earnings",
          "totalPurchases": "Purchases generated",
          "totalShares": "Total shares"
        },
        "title": "Earnings history",
        "viewAll": "View all"
      },
      "pending": {
        "availableOn": "Available on {{date}}",
        "availableOnDisclaimer": "You'll be able to collect this reward from that date.",
        "availableOnLabel": "Available on",
        "onItsWay": "On its way",
        "onItsWayDisclaimer": "This reward is on its way to your wallet. You'll be able to collect it very soon."
      },
      "plan": {
        "paid": "Paid",
        "pending": "Still to come",
        "progressSteps_one": "{{count}} of {{total}} rewards",
        "progressSteps_other": "{{count}} of {{total}} rewards",
        "progress_one": "{{count}} of {{total}} payments",
        "progress_other": "{{count}} of {{total}} payments",
        "status": {
          "inProgress": "In progress"
        },
        "step": {
          "expired": "Expired",
          "label": "Payment {{step}}",
          "labelReward": "Reward {{step}}",
          "paid": "Paid",
          "paidOn": "Paid on {{date}}",
          "unlockingOn": "Unlocking on {{date}}",
          "unlockingSoon": "Unlocking soon",
          "upcoming": "Unlocks at the next renewal",
          "upcomingAmount": "Unlocks as the subscription continues",
          "upcomingAmountReferee": "Unlocks as your subscription continues",
          "upcomingDuration_one": "Unlocks after {{count}} day of subscription",
          "upcomingDuration_other": "Unlocks after {{count}} days of subscription",
          "upcomingLater": "Unlocks with payment {{step}}",
          "upcomingLaterReferee": "Unlocks with your payment {{step}}",
          "upcomingReferee": "Unlocks at your next renewal"
        },
        "stopsWithSubscription": "Rewards stop when the subscription ends.",
        "total": "Subscription total"
      },
      "status": {
        "bank_depleted": "Awaiting funding by the brand",
        "cancelled": "Cancelled",
        "consumed": "Consumed",
        "expired": "Expired",
        "locked": "Locked",
        "pending": "Awaiting validation by the brand",
        "processing": "Processing",
        "settled": "To collect"
      },
      "trigger": {
        "create_referral_link": "Shared Link",
        "custom": "Custom",
        "purchase": "Purchase",
        "referral": "Referral",
        "unknown": "Reward"
      }
    },
    "rewardCode": {
      "codeLabel": "Reward code",
      "description": "Paste the reward code you copied from wallet.frak.id to claim your earnings.",
      "error": {
        "alreadyLinked": "This reward code has already been used.",
        "generic": "Something went wrong, please try again.",
        "invalid": "Incorrect or expired reward code, check the code copied from wallet.frak.id",
        "unresolved": "This reward code isn't linked to a purchase yet. Try again in a few minutes."
      },
      "paste": "Paste the code",
      "success": {
        "description": "You'll receive a notification as soon as a friend purchases via your link.",
        "merchantInfo": "Connected to {{merchantName}}",
        "title": "Your referral link has been found!"
      },
      "title": "Enter your reward code",
      "validate": "Validate the code"
    },
    "version": {
      "hardUpdate": {
        "cta": "Update now",
        "description": "Your version ({{currentVersion}}) is no longer supported. Update to {{minVersion}} or higher to continue using Frak Wallet.",
        "fallback": "Couldn't open the store automatically. Please update Frak Wallet manually from your device's app store.",
        "retry": "Try again",
        "title": "Update required"
      },
      "otaBoot": {
        "checking": "Checking for updates…",
        "downloading": "Downloading the latest version…"
      },
      "softUpdate": {
        "available": {
          "cta": "Update",
          "description": "Update Frak Wallet to get the latest features and improvements.",
          "title": "A new version is available"
        },
        "dismiss": "Later",
        "downloaded": {
          "cta": "Restart now",
          "title": "Update ready to install."
        },
        "inProgress": {
          "title": "Downloading update…"
        }
      }
    },
    "wallet": {
      "activateNotifications": "Turn on notifs to track your earnings in real time.",
      "addEmail": {
        "alreadyUsed": "This email address is already in use and can't be added. Try a different one.",
        "card": {
          "description": "Add your email to be able to recover your wallet later.",
          "title": "Add your email"
        },
        "clearAriaLabel": "Clear email address",
        "conflict": {
          "back": "Back to my profile",
          "combine": "Combine my accounts",
          "description": "This email is already linked to another wallet. Use a different email or come back later.",
          "descriptionMergeable": "This email is already on another of your accounts. You can combine them into one. We'll guide you through, whether the other account is on this device or another one.",
          "title": "Email already in use",
          "useDifferent": "Use a different email"
        },
        "continue": "Continue",
        "description": "Your email is only used to recover your account if you forget it. It will never be used to send you unsolicited messages.",
        "label": "Email",
        "placeholder": "your.email@gmail.com",
        "submitError": "Unable to save this email right now. Please try again.",
        "title": "Add your email"
      },
      "balance": {
        "label": "Total balance"
      },
      "distantReauth": {
        "action": "Reconnect",
        "description": "Your paired session expired. Scan with your phone to reconnect the same wallet.",
        "logout": "Log out",
        "pairing": "Scan with the phone holding your passkey to reconnect the same wallet.",
        "title": "Reconnect your wallet"
      },
      "errorFallback": {
        "message": "Reload the page to continue.",
        "reload": "Reload",
        "title": "Something went wrong"
      },
      "installWebApp": "<strong>Install wallet on home screen</strong> <br /> to find your gains at any time",
      "invite": {
        "text": "Earn $5 for each friend you invite. T&C apply",
        "title": "Invite friends, earn $5"
      },
      "login": {
        "accountCreation": "Account creation",
        "anotherAccount": "Connect another account",
        "autoReconnect": "Reconnecting automatically…",
        "button": "Use biometrics",
        "email": {
          "checkError": "Unable to verify this email right now. Please try again.",
          "description": "Enter the email linked to your wallet. We'll surface every passkey attached to it so you can pick the right one.",
          "notFound": {
            "create": "Create an account",
            "description": "We couldn't find a wallet linked to {{email}}. Want to create one with this email?",
            "title": "No account found",
            "useDifferent": "Use a different email"
          },
          "submit": "Continue",
          "title": "Sign in with your email"
        },
        "privy": "Connect via Privy",
        "recover": "Recover wallet from file",
        "title": "Log in to your wallet",
        "useEmail": "Sign in with email",
        "useMyAccount": "Continue with my account",
        "useQRCode": "Use QR code to connect"
      },
      "manageNotifications": "<strong>Manage notifications</strong> <br /> Open settings to control your notifications",
      "merge": {
        "consent": {
          "description": "We need a quick confirmation with the passkey from the other account to make sure both belong to you. You'll see a system prompt.",
          "error": "We couldn't confirm with the other passkey on this device. Make sure it's available here, then try again.",
          "help": {
            "description": "Your device will ask you to confirm with face, fingerprint or PIN, same as when you log in. We never see your biometrics.",
            "title": "What happens here"
          },
          "remote": {
            "description": "Scan this QR code with the device that holds your other passkey and approve the prompt there. We'll continue automatically.",
            "error": "We couldn't reach your other device. Try again, or pick a different email.",
            "preparing": "Preparing a secure connection…",
            "title": "Confirm on your other device"
          },
          "retry": "Try again",
          "title": "Confirm with your other passkey",
          "verify": "Confirm"
        },
        "discovery": {
          "description": "Pick how you want to confirm: on this device, or on the device that holds your other passkey.",
          "localError": "We couldn't find the other passkey on this device. Try scanning the code with your other device instead.",
          "localHint": {
            "body": "Tap above to confirm with the passkey of your other account here. Works automatically if you use iCloud Keychain across your devices.",
            "title": "Both passkeys on this device?"
          },
          "preparing": "Preparing a secure connection…",
          "scanHint": "Scan this code with the device that has your other account.",
          "title": "Combine your accounts",
          "useThisDevice": "Use this device"
        },
        "migrate": {
          "cancel": "Cancel",
          "description": "Sending everything to your primary account before we finalise the combine. This takes a few seconds.",
          "error": "The transfer didn't go through. Tap retry. We'll re-check your balances and try again.",
          "errorDescription": "Something interrupted the transfer. Your accounts are safe. Tap retry to try again with the latest balances.",
          "errorTitle": "We couldn't move your funds",
          "holdings": {
            "title": "Funds to move"
          },
          "loading": "Loading your balances, one second.",
          "loadingDescription": "We need to know what's on your other account before we move it.",
          "loadingTitle": "Checking your balances…",
          "pending": "Sending the transfer on-chain. Hang tight.",
          "readyDescription": "Tap below to transfer everything from your other account to your primary account in one go.",
          "readyTitle": "Move your funds",
          "retry": "Retry",
          "start": "Move my funds",
          "summaryError": "Loading your balances failed. Tap retry to try again.",
          "summaryErrorDescription": "Tap retry. We need this before we can move your funds.",
          "summaryErrorTitle": "We couldn't load your balances",
          "summaryRetry": "Retry",
          "title": "Moving your funds…"
        },
        "peerWaiting": {
          "description": "We sent the request to your paired device. Confirm it there and we'll continue automatically.",
          "title": "Approve on your other device"
        },
        "preview": {
          "cancel": "Cancel",
          "combineArrow": "↓ combine into ↓",
          "continue": "Continue",
          "description": "We found another account of yours using {{email}}. Here's what will move when you combine them. No changes happen until you confirm.",
          "errorDescription": "Something went wrong while preparing the combine. Please try again.",
          "errorRetry": "Try again",
          "errorTitle": "We couldn't load your accounts",
          "funds": {
            "description": "We'll transfer these from your other account to your primary account before combining.",
            "title": "Funds to move"
          },
          "gains": {
            "description": "{{referrals}} referrals, {{interactions}} interactions and {{assets}} reward events, all on one account.",
            "title": "What you'll get"
          },
          "labels": {
            "otherAccount": "Your other account",
            "thisAccount": "This account"
          },
          "loadingDescription": "We're double-checking both accounts before we show you what will move.",
          "loadingTitle": "Getting things ready…",
          "stats": {
            "assets": "Rewards",
            "interactions": "Interactions",
            "referrals": "Referrals"
          },
          "title": "Combine your accounts",
          "winnerBadge": "Stays as primary"
        },
        "settling": {
          "cancel": "Cancel",
          "description": "We're putting everything together. This usually takes a few seconds.",
          "error": "The combine couldn't finish. Tap retry. We'll pick up where we left off.",
          "errorDescription": "Something slipped on our side after you authorised. Tap retry. Your accounts are safe.",
          "errorTitle": "Almost there",
          "progress": {
            "body": "Linking your accounts, transferring referrals and rewards. Hang tight.",
            "title": "Working on it…"
          },
          "recover": {
            "invalidConsent": {
              "body": "Too much time passed since you confirmed with your other passkey. Reconfirm to continue. Your accounts are safe.",
              "cta": "Reconfirm",
              "title": "Confirmation expired"
            },
            "migrateReverted": {
              "body": "The transfer didn't land on-chain. Run it again to finish. Your accounts are safe.",
              "cta": "Move funds again",
              "title": "Funds didn't move"
            },
            "onChainMismatch": {
              "body": "Your accounts moved while we were combining them. Let's start over from the preview. Nothing is lost.",
              "cta": "Start over",
              "title": "Something looks different"
            }
          },
          "retry": "Retry",
          "title": "Combining your accounts…"
        },
        "sign": {
          "authorise": "Authorise",
          "cancel": "Cancel",
          "description": "One last confirmation to bring your two accounts together.",
          "error": "The combine couldn't be authorised. Tap try again. Your accounts are safe.",
          "errorDescription": "Something interrupted the combine. Your accounts are safe. Try again to finish.",
          "retry": "Try again",
          "title": "Authorise the combine"
        },
        "stepIndicator": "Step {{current}}/{{total}}",
        "success": {
          "back": "Back to my profile",
          "description": "{{email}} is linked to your wallet. Everything from your other account moved over: referrals, history, rewards.",
          "title": "Your accounts are now one"
        }
      },
      "modal": {
        "editReferralCode": {
          "ariaLabel": "Edit your referral code"
        },
        "explorerDetail": {
          "ariaLabel": "Merchant details"
        },
        "gameResult": {
          "ariaLabel": "Game result"
        },
        "gameWin": {
          "ariaLabel": "You won the Frak Game"
        },
        "moneriumBankFlow": {
          "ariaLabel": "Bank transfer"
        },
        "moneriumCallback": {
          "ariaLabel": "Connecting your bank account"
        },
        "moneriumOrderDetail": {
          "ariaLabel": "Transfer details"
        },
        "promotionLaunch": {
          "ariaLabel": "Frak special offer"
        },
        "rewardDetail": {
          "ariaLabel": "Reward details"
        },
        "welcomeDetail": {
          "ariaLabel": "Welcome to Frak"
        }
      },
      "modalError": {
        "message": "The app was updated since this page loaded. Reload to continue.",
        "messageOffline": "You're offline, so this couldn't load. It'll work once you're back online.",
        "reload": "Reload",
        "title": "Couldn't open that"
      },
      "notifications": {
        "noNotifications": "No notifications"
      },
      "offline": {
        "description": "Some features may be unavailable until your connection is restored.",
        "title": "You're offline"
      },
      "openLogin": {
        "login": "Connect with biometrics",
        "webauthnNotSupported": "WebAuthn is not supported on this device"
      },
      "pageTitle": "Wallet",
      "password": {
        "enter": "Enter password",
        "minimum": "Minimum password length is 5",
        "pleaseEnter": "Please enter a password",
        "required": "Password is required"
      },
      "pendingEmpty": {
        "confirm": "Got it",
        "description": "As soon as a purchase is made through your sharing link, your earnings will appear here.",
        "title": "You don't have any earnings yet"
      },
      "pendingGains": {
        "confirm": "Collect my earnings",
        "description": "Your earnings have arrived. Collect them now into your wallet.",
        "heading": "Great news!\nMoney is waiting for you.",
        "subtitle": "Pending earnings",
        "success": "Earnings collected!",
        "unpaid": "Plus {{amount}} still to come"
      },
      "pendingReferral": {
        "success": "You have claimed your reward successfully!",
        "text": "You got {{eurClaimable}} EUR pending thanks to your referral activities!",
        "title": "Pending referral reward"
      },
      "profile": {
        "biometricPrompt": "Require {{biometryLabel}} at every app launch",
        "changeEmail": "Change email address",
        "currentDeviceConnected": "Connected",
        "enableNotifications": "Enable notifications",
        "favorites": "My favorite brands",
        "helpSupport": "Help & support",
        "lastConnection": "Last connection",
        "manageNotifications": "Manage notifications",
        "managePairings": "Manage paired devices",
        "notificationDeniedHelp": "Notifications blocked by browser. Enable them in browser settings.",
        "notificationSettings": "Notifications",
        "pageTitle": "Profile",
        "privacyPolicy": "Privacy Policy",
        "rateApp": "Rate the app",
        "recoveryOptions": "Recovery options",
        "security": {
          "heading": "Secure your wallet",
          "headingSecured": "Your wallet is secured",
          "progressLabel": "Wallet security progress",
          "steps": {
            "addEmail": {
              "cta": "Add an email",
              "description": "Protect your wallet and recover your access if you lose or change device.",
              "title": "Add an email"
            },
            "secured": {
              "description": "Your email and recovery are all set. Your wallet is fully protected."
            },
            "setupRecovery": {
              "cta": "Set up recovery",
              "description": "Add a recovery option so you can always restore access to your wallet.",
              "title": "Set up recovery"
            },
            "updateRecovery": {
              "cta": "Update recovery options",
              "description": "Your recovery expires soon. Refresh it to keep your wallet protected.",
              "title": "Update recovery options"
            },
            "verifyEmail": {
              "cta": "Validate my email",
              "description": "Confirm your email address so it can be used to recover your wallet.",
              "title": "Validate your email"
            }
          }
        }
      },
      "promotion": {
        "homeLine": "Until {{date}}, at the brands.",
        "launch": {
          "close": "Later",
          "cta": "Discover the brands",
          "description_doubled": "Until {{date}}, your cashback and referral rewards are doubled at the brands. Treat yourself and share it with your friends!",
          "description_multiplied": "Until {{date}}, your cashback and referral rewards are multiplied by {{multiplier}} at the brands. Treat yourself and share it with your friends!"
        }
      },
      "reauth": {
        "action": "Verify identity",
        "description": "Please verify your identity to continue.",
        "logout": "Log out",
        "title": "Session expiring"
      },
      "recoverySetup": {
        "backup": {
          "continue": "Done",
          "copied": "Copied",
          "copy": "Copy",
          "description": "This is your encrypted recovery backup. Keep your own copy somewhere safe, like a password manager.",
          "hide": "Hide",
          "retry": "Save again",
          "reveal": "Reveal",
          "saveError": "We couldn't save your backup to our servers. Please retry before continuing.",
          "title": "Save your backup",
          "warning": "Anyone who has both this backup code and your password can take full control of your wallet. Store them in separate places."
        },
        "config": {
          "activeTitle": "Recovery is active",
          "deleteAction": "Turn off recovery",
          "deleteDescription": "Turn recovery off completely. Your recovery key is disabled on-chain and your encrypted backup is deleted.",
          "deleteTitle": "Delete recovery",
          "description": "Recovery lets you restore your wallet if you lose access to this device.",
          "endLabel": "Expires",
          "never": "Never",
          "refreshDescription": "Keep your current recovery key and move its validity window, or replace it with a brand new one.",
          "replaceKeyAction": "Replace recovery key",
          "startLabel": "Usable from",
          "statusLabel": "Status",
          "testButton": "Test password",
          "testDescription": "Check that you still remember your recovery password. It never leaves this device.",
          "testInvalid": "That password doesn't match your backup.",
          "testPlaceholder": "Enter your password",
          "testTitle": "Check your password",
          "testValid": "Password is correct.",
          "title": "Recovery",
          "updateDatesAction": "Change validity dates"
        },
        "dates": {
          "confirm": {
            "authorise": "Update dates",
            "cancelled": "Authorization was cancelled.",
            "cancelledDescription": "You cancelled the authorization. You can try again whenever you're ready.",
            "description": "Confirm to update your recovery validity on-chain. Your recovery key stays the same.",
            "failed": "Recovery update failed.",
            "failedDescription": "Something went wrong while updating your recovery. You can try again.",
            "keyLabel": "Recovery key",
            "keyUnchanged": "Unchanged",
            "retry": "Try again",
            "title": "Confirm the new dates"
          },
          "dates": {
            "continue": "Continue",
            "description": "Choose when your recovery can be used. Your recovery key stays the same.",
            "title": "Update validity dates"
          },
          "password": {
            "continue": "Continue",
            "description": "Enter your recovery password to keep your current recovery key. It never leaves this device.",
            "invalid": "That password doesn't match your backup. If you've lost it, create a new recovery key instead.",
            "placeholder": "Enter your password",
            "replaceAction": "Create a new recovery key",
            "title": "Confirm your password"
          },
          "success": {
            "description": "Your recovery validity dates are now updated on-chain.",
            "done": "Back to my profile",
            "title": "Validity updated"
          }
        },
        "delete": {
          "confirm": {
            "authorise": "Delete recovery",
            "cancelled": "Authorization was cancelled.",
            "cancelledDescription": "You cancelled the authorization. You can try again whenever you're ready.",
            "description": "This disables your recovery key on-chain and deletes your encrypted backup. This can't be undone - you'll have to set recovery up again from scratch.",
            "failed": "Recovery deletion failed.",
            "failedDescription": "Something went wrong while deleting your recovery. You can try again.",
            "retry": "Try again",
            "title": "Delete recovery",
            "warning": "Once deleted, your current recovery key and backup stop working permanently. You can set up a new recovery anytime."
          },
          "password": {
            "continue": "Continue",
            "description": "Enter your recovery password to confirm you want to delete recovery. It never leaves this device.",
            "invalid": "That password doesn't match your backup. Enter the correct password to delete recovery.",
            "placeholder": "Enter your password",
            "title": "Confirm your password"
          },
          "success": {
            "description": "Your recovery key has been disabled on-chain and your encrypted backup has been deleted.",
            "done": "Back to my profile",
            "title": "Recovery deleted"
          }
        },
        "password": {
          "continue": "Continue",
          "dateRangeError": "The start date must be before the end date.",
          "description": "Choose a password to encrypt your recovery backup, and optionally control when it can be used.",
          "endHelp": "Recovery stops working after this date. Defaults to and is capped at two years from now.",
          "endLabel": "End date (optional)",
          "hint": "At least {{min}} characters.",
          "label": "Password",
          "placeholder": "Enter a strong password",
          "startHelp": "Recovery can only be used after this date. Defaults to one week from now as a safety delay.",
          "startLabel": "Start date (optional)",
          "title": "Protect your recovery",
          "toggle": "Toggle password visibility",
          "warning": "Choose a strong password. We can never reset or recover it - if you forget it, your backup is permanently useless."
        },
        "refresh": {
          "replaceNote": "This replaces your current recovery key and password. Your old backup stops working once you authorize the change.",
          "signDescription": "Confirm to replace your recovery key on-chain. Your previous key stops working immediately.",
          "successDescription": "Your new recovery key is active and your previous backup has been replaced.",
          "successTitle": "Recovery key replaced"
        },
        "sign": {
          "authorise": "Authorize recovery",
          "cancelled": "Authorization was cancelled.",
          "cancelledDescription": "You cancelled the authorization. You can try again whenever you're ready.",
          "description": "Confirm to enable recovery on your wallet. This creates your recovery key and registers it on-chain.",
          "failed": "Recovery setup failed.",
          "failedDescription": "Something went wrong while enabling recovery. You can try again.",
          "retry": "Try again",
          "title": "Authorize recovery"
        },
        "stepIndicator": "Step {{current}}/{{total}}",
        "success": {
          "description": "Your wallet recovery is now active and your encrypted backup is saved.",
          "done": "Back to my profile",
          "title": "Recovery is set up"
        }
      },
      "recoveryUsage": {
        "blob": {
          "continue": "Continue",
          "invalid": "This doesn't look like a valid recovery backup. Make sure you copied the whole code.",
          "label": "Recovery backup",
          "paste": "Paste",
          "placeholder": "Paste your recovery backup here",
          "toggle": "I have a recovery backup instead"
        },
        "description": "Enter your email and we'll send you a recovery link, if your wallet is set up for email recovery.",
        "email": {
          "action": "Send recovery link",
          "error": "Something went wrong. Please try again.",
          "label": "Email address",
          "placeholder": "you@example.com",
          "sent": "If that email is registered and verified, we've sent your recovery link. Check your inbox."
        },
        "password": {
          "continue": "Continue",
          "description": "Enter the recovery password you chose during setup. It never leaves this device.",
          "invalid": "That password doesn't match this backup.",
          "placeholder": "Enter your recovery password",
          "title": "Unlock your backup"
        },
        "stepIndicator": "Step {{current}}/{{total}}",
        "success": {
          "description": "Your new passkey has been added and your wallet is recovered. You're now signed in.",
          "done": "Go to my wallet",
          "title": "Welcome back"
        },
        "title": "Recover your wallet",
        "validate": {
          "authorise": "Recover my wallet",
          "cancelled": "Recovery was cancelled.",
          "cancelledDescription": "You cancelled the prompt. You can try again whenever you're ready.",
          "description": "Confirm to add a new passkey to this wallet. You'll be asked to create it on this device.",
          "expired": {
            "description": "This recovery expired on {{date}}. Set up recovery again from a logged-in device to get a fresh backup.",
            "title": "Recovery expired"
          },
          "expiresLabel": "Usable until",
          "failed": "Recovery failed.",
          "failedDescription": "Something went wrong while recovering your wallet. You can try again.",
          "guardianMismatch": {
            "description": "This backup belongs to a different recovery setup than the one configured on this wallet.",
            "title": "Backup doesn't match"
          },
          "loadingDescription": "Reading this wallet's recovery configuration on-chain…",
          "loadingTitle": "Checking your recovery",
          "never": "No expiry",
          "notConfigured": {
            "description": "This wallet doesn't have recovery enabled, so it can't be recovered with a backup.",
            "title": "No recovery on this wallet"
          },
          "readError": {
            "description": "We couldn't read this wallet's recovery setup. Check your connection and try again.",
            "title": "Couldn't check this wallet"
          },
          "retry": "Try again",
          "title": "Confirm recovery",
          "tooEarly": {
            "description": "For your security, this wallet can only be recovered from {{date}}. Please come back then.",
            "title": "Not available yet"
          },
          "tryAnother": "Use a different backup",
          "walletLabel": "Wallet"
        }
      },
      "referral": {
        "create": {
          "autoConfirmLabel": "Generated for you",
          "autoGenerate": "Generate automatically",
          "description": "As soon as someone signs up with your code and places an order on one of our partner sites, you both earn money.",
          "errorAlreadyActive": "You already have an active referral code.",
          "errorCodeUnavailable": "This code is no longer available, please pick another one.",
          "errorGeneric": "Something went wrong. Please try again.",
          "hint": "Pick 4 letters to generate your code.",
          "label": "Customize your code",
          "personalizeCta": "Customize my code",
          "placeholder": "e.g. LOLA10",
          "searchingCode": "Searching for an available code",
          "submitCta": "Validate my code",
          "suggestionsLabel": "Choose your code",
          "terms": "By sharing or using a code, you agree to <termsLink>FRAK's terms and conditions</termsLink>.",
          "title": "My referral code"
        },
        "edit": {
          "attentionBody": "Changing your code revokes the previous one. Links you've already shared will stop working.",
          "attentionTitle": "Heads up",
          "cancel": "Cancel",
          "cancelConfirm": {
            "confirmCta": "Discard changes",
            "continueCta": "Keep editing",
            "description": "Your current code will be kept. Your changes won't be saved.",
            "title": "Discard changes"
          },
          "title": "Edit my code"
        },
        "enterCode": {
          "cta": "Enter a referral code",
          "description": "Earn money on every purchase you make across all partner sites.",
          "title": "Enter a referral code"
        },
        "invite": {
          "cta": "Generate my code",
          "description": "Create your code and share it with your loved ones to earn even more money.",
          "title": "Invite your friends to Frak"
        },
        "menuLabel": "Referrals",
        "modify": "Modify",
        "redeem": {
          "active": "Active",
          "activeSince": "Activated on",
          "confirmDelete": {
            "cancelCta": "Cancel",
            "confirmCta": "Delete the code",
            "description": "You'll no longer benefit from this code on your future purchases. You can add a new one at any time.",
            "title": "Delete this\nreferral code?"
          },
          "deleteCta": "Delete active code",
          "description": "Enter a friend's or creator's code and you'll both benefit.",
          "errorAlreadyRedeemed": "You already have an active referral code.",
          "errorCycle": "This code can't be used with your account.",
          "errorGameClosed": "This game isn't open right now. Watch for the next one on Instagram.",
          "errorGeneric": "Something went wrong. Please try again.",
          "errorInvalid": "This code isn't valid.",
          "errorNotFound": "This code does not exist. Make sure it's correct.",
          "errorSelf": "You can't use your own code.",
          "label": "Referral code",
          "placeholder": "e.g. LOLA10",
          "submitCta": "Apply the code",
          "title": "Got a referral code?"
        },
        "share": {
          "activeSince": "Active since",
          "copiedToast": "Referral code copied",
          "copyCode": "Copy code",
          "copyLink": "Copy link",
          "gameHint": "For every friend who signs up with your code, you earn 2 tickets in the draw.",
          "gameShareText": "Join the Frak Game with my code {{code}} and try to win {{prize}}!",
          "linkCopiedToast": "Referral link copied",
          "modifyCta": "Modify my code",
          "qrCaption": "Scan to sign up with my code",
          "savedToast": "New code saved",
          "shareCta": "Share my code",
          "shareText": "Use my referral code {{code}} to sign up on Frak."
        },
        "title": "Referrals"
      },
      "register": {
        "button": {
          "alreadyRegistered": "You already have a wallet on your device<br />Redirecting to the login page",
          "create": "Create your <strong>wallet</strong> <sup>*</sup> in a second with biometry",
          "error": "Error during registration, please try again",
          "inProgress": "Wallet creation in progress<br />Waiting for your biometry validation"
        },
        "notice": "<sup>*</sup>encrypted digital account where you can find all the content you own, your consumption data and the rewards you earn",
        "useExisting": "Use an existing wallet",
        "useQRCode": "Use QR code to connect"
      },
      "registerDemo": {
        "button": {
          "create": "Create your demo wallet",
          "error": "Error during registration, please try again",
          "inProgress": "Wallet creation in progress"
        },
        "description": "Spin up a temporary wallet to explore Frak. No biometrics, no recovery, just a sandbox.",
        "title": "Try Frak in demo mode"
      },
      "sessionExpiring": {
        "banner": "Refresh now to stay signed in.",
        "bannerAction": "Refresh session",
        "bannerDismiss": "Dismiss session expiry notice",
        "title": "Session expiring soon"
      },
      "settings": {
        "biometryInfo": "Biometry informations",
        "deleteAccount": "Delete my account",
        "deletePrivateKey": "Delete private key",
        "ecdsaInfo": "Login informations",
        "ecdsaWallet": "Ecdsa wallet",
        "legal": "Legal",
        "privateKey": "Private key",
        "termsOfUse": "Terms and conditions"
      },
      "share-and-earn": "Share<br />& Earn",
      "stats": {
        "lifetime": "Lifetime",
        "pending": "Pending"
      },
      "tabBar": {
        "explorer": "Explorer",
        "profile": "Profile",
        "wallet": "Wallet"
      },
      "tokens": {
        "amountLessThanBalance": "Amount must be less than balance",
        "amountPositive": "Amount must be positive",
        "amountToSend": "Amount to send",
        "bridgeBnbUsdc": "Bridge Binance-Peg USDC from BNB Smart Chain",
        "bridgeOptimismUsdc": "Bridge USDC from Optimism",
        "bridgeBaseUsdc": "Bridge USDC from Base",
        "fundingNotice": "Use your own external wallet. Check fees and keep ETH for gas. Bitpont may earn a fee. After settlement, send native USDC on Arbitrum One to your verified Frak address, then return to review the transfer.",
        "fundingTitle": "Get USDC on Arbitrum with Bitpont",
        "sendTitle": "Transfer to a crypto wallet",
        "swapArbitrumEth": "Swap ETH on Arbitrum One"
      },
      "transferEmpty": {
        "description": "Share products with your friends to start earning money.",
        "discover": "Discover offers",
        "title": "You don't have any money to transfer yet"
      },
      "transferModal": {
        "bankAccount": "Bank account",
        "bankAccountDescription": "Add an IBAN",
        "description": "Choose one of the following options to transfer your earnings.",
        "title": "Transfer",
        "wallet": "Wallet",
        "walletDescription": "Transfer to a crypto wallet"
      },
      "transferToBank": "Transfer to my bank",
      "transferredEmpty": {
        "confirm": "Got it",
        "description": "The total of your earnings will appear here once you make a transfer to your bank account.",
        "title": "You haven't transferred any earnings yet"
      },
      "upgrade": {
        "action": "Update",
        "description": "An update is ready for your wallet. Confirm with your passkey to continue.",
        "error": "The update didn't go through. Please try again.",
        "retry": "Try again",
        "title": "Wallet update"
      },
      "verifyEmail": {
        "changeEmail": {
          "alreadyUsed": "This email address is already in use. Try a different one.",
          "clearAriaLabel": "Clear email address",
          "continue": "Send code",
          "description": "Enter a new email address. We'll send a code to verify it; your current email stays active until then.",
          "label": "Email",
          "placeholder": "your.email@gmail.com",
          "title": "Change your email"
        },
        "changeEmailLink": "Use a different email",
        "codeLabel": "Verification code",
        "description": "Enter the 6-digit code we email you to confirm your address. You can paste it or tap the button in the email.",
        "error": {
          "expired": "This code has expired. Send a new one.",
          "invalid": "Incorrect code. Please try again.",
          "network": "Something went wrong. Please try again.",
          "send": "Couldn't send the code. Please try again.",
          "tooManyAttempts": "Too many attempts. Send a new code."
        },
        "pasteCode": "Paste code",
        "pasteError": "Couldn't read the clipboard. Paste or type the code manually.",
        "resendIn": "Resend in {{seconds}}s",
        "sendCode": "Send verification code",
        "statusPending": "Not verified yet",
        "statusPendingNew": "Verify your new email address",
        "success": {
          "back": "Back to my profile",
          "description": "{{email}} is now verified. Set up recovery next so you can recover your account if you ever lose access.",
          "setupRecovery": "Set up recovery",
          "title": "Email verified"
        },
        "title": "Verify your email",
        "verify": "Verify",
        "verifying": {
          "description": "Hang tight while we confirm your code.",
          "title": "Verifying your email…"
        }
      },
      "welcome": {
        "check1": "Explore partner brands",
        "check2": "Recommend your favorite products",
        "check3": "Earn money with every referral",
        "detail": {
          "discoverOffers": "Discover offers",
          "howItWorks": "How does it work?",
          "legal": "FRAK's <termsLink>terms and conditions</termsLink> apply.",
          "step1Description": "Discover products to recommend to your friends and family.",
          "step1Title": "Explore our partner brands",
          "step2Description": "A personalized link is automatically generated every time you share. If they make a purchase through your link, you earn money.",
          "step2Title": "Share an article with your friends",
          "step3Description": "Transfer your earnings to your bank account with just one click.",
          "step3Title": "Earn money"
        },
        "frakBonus": {
          "description": "Enjoy a cashback bonus on your first purchase at each partner brand.",
          "title": "Cashback on your first purchase"
        },
        "invite": {
          "check1": "Create your referral code.",
          "check2": "Share it with your friends.",
          "check3": "Earn money on every purchase made across all partner sites.",
          "title": "Invite your friends to Frak"
        },
        "notifications": {
          "description": "Enable notifications to track your earnings in real time.",
          "title": "Don't miss any earnings!"
        },
        "text": "This wallet will enable you to collect all the rewards and much more.",
        "title": "Welcome in your wallet"
      }
    }
  }
}
