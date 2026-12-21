export default interface Resources {
  "translation": {
    "auth": {
      "invite": {
        "alreadyAuthenticated": "You are logged in with another account. Log out to accept the invitation for {{email}}.",
        "alreadyClaimed": "This invitation was already used. Log in with {{email}} instead.",
        "askToResend": "Ask the person who invited you to send a new invitation.",
        "genericError": "We could not accept the invitation. Check your password and try again. If it keeps failing, ask for a new invitation.",
        "goToLogin": "Go to log in",
        "invalidToken": "This invitation link is invalid or has expired.",
        "openDashboard": "Go to the dashboard",
        "signOutFirst": "Log out to accept this invitation",
        "submit": "Accept invitation",
        "subtitle": "Invited by {{inviterName}}. Choose a password to join the team.",
        "title": "You've been invited to be an admin of <strong>{{merchantName}}</strong> on Frak"
      },
      "login": {
        "back": "Back",
        "connect": "Continue with Frak",
        "connectHint": "New here? We create your account. Already have one? You get your account back.",
        "dashboardImageAlt": "Preview of the Frak dashboard",
        "email": {
          "backToLogin": "Back to log in",
          "createPasswordPlaceholder": "Create a password",
          "emailPlaceholder": "Email address",
          "existingAccountHint": "If this email already has an account, log in with its password or reset it.",
          "forgotPassword": "Forgot your password?",
          "loginError": "We could not log you in. Check your email and password, or reset your password.",
          "newPasswordPlaceholder": "New password",
          "noAccount": "No account yet?",
          "passwordHint": "At least 10 characters.",
          "passwordPlaceholder": "Password",
          "registerCta": "Create account",
          "registerError": "We could not create your account. Check your email and password, then try again.",
          "registerSubmit": "Create account",
          "resetCodePlaceholder": "Reset code",
          "resetInstructions": "Enter the email of your account. We send you a code to reset your password.",
          "resetRequestError": "We could not send the code. Check your email address and try again.",
          "resetSent": "If an account exists for this email, we sent you a code. It is valid for 10 minutes. Check your spam folder if you do not see it. Enter it below with your new password.",
          "resetSubmit": "Reset password",
          "resetSuccess": "Your password has been reset. You can now log in.",
          "sendResetCode": "Send reset code",
          "submit": "Log in"
        },
        "footerCopyright": "© {{year}} FrakLabs. All rights reserved.",
        "footerPrivacy": "Privacy policy",
        "footerTerms": "Terms and conditions",
        "frakLabsLogoAlt": "Frak Labs",
        "heroSubtitle": "Manage your campaigns and rewards in one place.",
        "heroTitleLine1": "Welcome to the",
        "heroTitleLine2": "Frak dashboard",
        "methods": {
          "email": "Continue with email",
          "shopify": "Continue with Shopify"
        },
        "or": "or",
        "sessionError": "We could not finish logging you in. Try again. If it keeps failing, use another method or email hello@frak-labs.com.",
        "shopify": {
          "invalidDomain": "Enter your store address, like my-store.myshopify.com.",
          "label": "Shopify store address",
          "redirecting": "Taking you to Shopify…",
          "submit": "Continue with Shopify"
        },
        "ssoError": "We could not log you in with Shopify. Try again. If it keeps failing, use another method or email hello@frak-labs.com.",
        "walletError": "We could not log you in with your Frak wallet. Try again. If it keeps failing, use another method or email hello@frak-labs.com.",
        "walletRateLimited": "Too many attempts from your network. Try again later, or log in with an account you already have."
      },
      "twoFactor": {
        "codePlaceholder": "6-digit code",
        "email": {
          "resend": "Resend code",
          "resent": "Code sent",
          "sendCode": "Send code by email",
          "sentHint": "Enter the code we sent to your email."
        },
        "genericError": "The verification failed. Try again.",
        "method": {
          "email": "Email code",
          "siwe": "Frak wallet",
          "totp": "Authenticator app"
        },
        "noMethods": {
          "cta": "Go to settings",
          "description": "This action needs an extra check, and your account has none yet. In Settings, set up 2-step verification with an authenticator app, then come back.",
          "title": "Add a way to confirm it's you"
        },
        "pendingHint": "Checking your login…",
        "siwe": {
          "cta": "Confirm with my Frak wallet",
          "hint": "Your Frak wallet opens. Approve to confirm it's you. Nothing is charged."
        },
        "subtitle": "Confirm it's you to continue.",
        "title": "2-step verification",
        "totp": {
          "hint": "Enter the 6-digit code from your authenticator app (Google Authenticator, Authy).",
          "recoveryHint": "Enter one of your backup codes.",
          "recoveryNotice": "Each backup code works once. This is not the 6-digit code from your authenticator app.",
          "recoveryPlaceholder": "Backup code",
          "useCode": "Use your authenticator app",
          "useRecovery": "Use a backup code"
        },
        "verify": "Verify"
      },
      "verifyEmail": {
        "continue": "Continue",
        "hint": "We use a code sent by email to confirm your address.",
        "resend": "Send a new code",
        "resent": "Code sent",
        "sendCode": "Send code",
        "sendError": "We could not send the code. Wait a moment, then try again.",
        "success": "Your email is verified.",
        "title": "Verify your email",
        "verifyError": "That code did not work. Check it, or ask for a new one."
      }
    },
    "bank": {
      "banner": {
        "ctaAddFunds": "Add funds",
        "ctaManageBank": "Manage budget",
        "ctaSetup": "Set up budget",
        "depleted": "Your reward budget is empty. Rewards can't be paid.",
        "notDeployed": "Your reward budget isn't set up yet. Set it up to add funds and pay rewards.",
        "paused": "Rewards are paused, so no reward is paid. Open “Manage budget”. Turning “Pay rewards” back on needs a linked Frak wallet.",
        "warning": "Your budget is low, or your spending limit is below your budget. Open “Manage budget”, then add funds or raise the limit."
      }
    },
    "campaigns": {
      "actions": {
        "archive": "Archive",
        "archiveTitle": "Archive campaign",
        "cancel": "Cancel",
        "confirmArchive": "Archive <strong>{{name}}</strong>? It stops running and you can't resume or edit it later.",
        "confirmDelete": "Delete <strong>{{name}}</strong>? This can't be undone.",
        "confirmPause": "Pause <strong>{{name}}</strong>? It stops earning rewards until you resume it.",
        "confirmResume": "Resume <strong>{{name}}</strong>? It earns rewards again.",
        "delete": "Delete",
        "deleteTitle": "Delete campaign",
        "error": "The action failed. Try again. If it keeps failing, email hello@frak-labs.com.",
        "errorArchive": "The campaign was not archived. Try again. If it keeps failing, email hello@frak-labs.com.",
        "errorDelete": "The campaign was not deleted. Try again. If it keeps failing, email hello@frak-labs.com.",
        "errorPause": "The campaign was not paused. Try again. If it keeps failing, email hello@frak-labs.com.",
        "errorResume": "The campaign was not resumed. Try again. If it keeps failing, email hello@frak-labs.com.",
        "errorResumeProvider": "Connect Recharge before resuming a subscription campaign: open the “Connections” tab of your store, connect Recharge, then select “Resume” again.",
        "newCampaign": "Create campaign",
        "pause": "Pause",
        "pauseTitle": "Pause campaign",
        "resume": "Resume",
        "resumeTitle": "Resume campaign"
      },
      "affiliateReport": {
        "actionsOverTime": "Actions per day",
        "brand": {
          "title": "TakeAds store #{{id}}"
        },
        "clicksOverTime": "Clicks per day",
        "kpi": {
          "actions": "Actions",
          "clicks": "Clicks",
          "conversion": "Click to action rate",
          "sales": "Orders"
        },
        "noData": "No data for this period. Choose a longer period.",
        "revenue": {
          "commission": "Commission",
          "currency": "Currency",
          "orders": "Order amount",
          "title": "Sales by currency"
        },
        "status": {
          "canceled": "Canceled",
          "confirmed": "Confirmed",
          "pending": "Pending",
          "settled": "Paid"
        },
        "statusBreakdown": "Actions by status",
        "truncated": "Some data is missing because the period is too long. Choose a shorter period."
      },
      "bulk": {
        "archive": "Archive",
        "archiveTitle": "Archive campaigns",
        "clear": "Deselect all",
        "confirmArchive_one": "Archive <strong>{{count}}</strong> campaign? You can't resume or edit it later.",
        "confirmArchive_other": "Archive <strong>{{count}}</strong> campaigns? You can't resume or edit them later.",
        "confirmDelete_one": "Delete <strong>{{count}}</strong> campaign? This can't be undone.",
        "confirmDelete_other": "Delete <strong>{{count}}</strong> campaigns? This can't be undone.",
        "confirmPause_one": "Pause <strong>{{count}}</strong> campaign? It stops earning rewards until you resume it.",
        "confirmPause_other": "Pause <strong>{{count}}</strong> campaigns? They stop earning rewards until you resume them.",
        "delete": "Delete",
        "deleteTitle": "Delete campaigns",
        "pause": "Pause",
        "pauseTitle": "Pause campaigns",
        "selected_one": "{{count}} selected",
        "selected_other": "{{count}} selected",
        "skipped_one": "{{count}} selected campaign can't take this action and is skipped.",
        "skipped_other": "{{count}} selected campaigns can't take this action and are skipped."
      },
      "create": {
        "actions": {
          "back": "Back",
          "continue": "Continue",
          "draftSaved": "Draft saved.",
          "publish": "Publish",
          "saveDraft": "Save as draft",
          "saveError": "We could not save. Try again. If it keeps failing, email hello@frak-labs.com."
        },
        "basics": {
          "currency": {
            "chooseAnother": "Choose another currency",
            "chooseAnotherDescription": "Use a different currency for this campaign only",
            "defaults": {
              "eure": "Euro (EUR)",
              "fallback": "Your store’s default currency",
              "usdc": "US dollar (USDC)"
            },
            "description": "Ambassadors are paid in this currency. Keep your store’s default unless you need another.",
            "label": "Reward currency",
            "recommended": "Recommended",
            "useDefault": "Use your store’s default currency"
          },
          "merchant": {
            "description": "Changing the store starts a new campaign.",
            "label": "Store",
            "placeholder": "Select a store"
          },
          "title": {
            "continueHint": "Enter a campaign title to continue.",
            "hint": "Only you can see this name.",
            "label": "Campaign title",
            "placeholder": "E.g. Summer sales 2026",
            "required": "Enter a campaign title"
          }
        },
        "budget": {
          "cap": {
            "commission": "Frak commission",
            "hint": "The most this campaign can spend. It is not a deposit: rewards are paid from the budget you added to your store.",
            "hintDaily": "The most this campaign can spend per day. It is not a deposit: rewards are paid from the budget you added to your store.",
            "hintMonthly": "The most this campaign can spend per month. It is not a deposit: rewards are paid from the budget you added to your store.",
            "hintWeekly": "The most this campaign can spend per week. It is not a deposit: rewards are paid from the budget you added to your store.",
            "label": "Budget amount",
            "placeholder": "E.g. 500",
            "required": "Enter a budget above 0",
            "rewards": "Rewards"
          },
          "continueHint": {
            "amount": "Enter a budget amount to continue.",
            "dates": "Check the dates to continue.",
            "schedule": "Choose when the campaign starts to continue."
          },
          "period": {
            "daily": "Per day",
            "description": "Choose “Whole campaign” for one total amount, or a limit per day, per week or per 30-day month.",
            "global": "Whole campaign",
            "label": "Budget period",
            "monthly": "Per month",
            "weekly": "Per week"
          },
          "planBelowCap": "This budget ({{cap}}) is below the rewards of one plan ({{cost}}), so no new subscriber can be rewarded. Raise the budget amount.",
          "planCost_one": "A plan sets aside {{cost}} of rewards per subscriber: this budget covers {{count}} new subscriber ({{period}}).",
          "planCost_other": "A plan sets aside {{cost}} of rewards per subscriber: this budget covers {{count}} new subscribers ({{period}}).",
          "schedule": {
            "datePlaceholder": "dd/mm/yyyy",
            "description": "Choose when the campaign starts. You can also set an end date.",
            "descriptionRecurring": "Without an end date, the campaign has no scheduled end.",
            "endDate": "End date",
            "endDateInvalid": "The end date cannot be before the start date",
            "endDateRequired": "Select an end date",
            "immediate": {
              "description": "Starts as soon as you publish",
              "title": "Start immediately"
            },
            "invalidDate": "Enter a valid date",
            "label": "Schedule",
            "openCalendar": "Open calendar",
            "range": {
              "description": "The campaign runs between two dates",
              "title": "Start and end dates"
            },
            "required": "Choose when the campaign starts",
            "startDate": "Start date",
            "startDateRequired": "Select a start date",
            "startOnly": {
              "description": "Runs from the date you choose, with no end date",
              "title": "Start on a date"
            }
          },
          "subscriptionReserve": "For each new subscriber, the rewards of the whole plan are set aside from this budget right away: every reward for the ambassador and the referred customer. Rewards that expire before they are paid go back to the budget.",
          "uncappedPercent": "Some plan rewards pay a percentage of a subscriber’s payment, with no maximum. Their cost depends on that payment, so it is not part of the plan cost and is not set aside for each subscriber. Leave some margin in your budget."
        },
        "cancel": {
          "close": "Close",
          "confirm": "Close without saving",
          "description": "Changes on this step will be lost. Steps you already completed stay in your draft.",
          "dismiss": "Stay",
          "title": "Close without saving this step?"
        },
        "goals": {
          "checkingConnection": "Checking your Recharge connection…",
          "continueHint": "Choose a goal to continue.",
          "info": "Ambassadors are the people who share your store. The goal sets which action earns them a reward.",
          "options": {
            "registration": {
              "description": "Someone signs up on your store. The reward is a fixed amount.",
              "title": "Registration"
            },
            "sales": {
              "description": "A customer places an order through an ambassador’s link. You can reward a percentage of the order and choose products.",
              "title": "Sales"
            },
            "subscription": {
              "description": "A referred customer subscribes through an ambassador’s link. Rewards are paid on the first payment, then as they keep paying.",
              "notConnected": "Subscriptions work with Recharge on Shopify stores for now. Connect Recharge in the “Connections” tab of your store to use this goal.",
              "title": "Subscriptions"
            },
            "traffic": {
              "description": "Someone visits your store through an ambassador’s link. The reward is a fixed amount.",
              "title": "Traffic"
            }
          },
          "required": "Select a goal"
        },
        "products": {
          "addValue": "Add a value",
          "advanced": "This product selection was set up outside this form. You can see it here, but you cannot change it.",
          "disabledReason": "Enter a value to continue.",
          "field": {
            "name": "Product name",
            "productId": "Product ID",
            "quantity": "Quantity",
            "sku": "SKU",
            "totalPrice": "Total for this product",
            "unitPrice": "Unit price"
          },
          "fieldLabel": "Product detail",
          "hint": {
            "exactText": "Type it exactly as in your store. Capital letters count.",
            "negated": "The reward is then calculated only on the other products. A fixed amount is not possible.",
            "numeric": "Checked on each product line, not on the whole order.",
            "partialName": "To match part of a name, choose contains."
          },
          "mode": {
            "all": {
              "description": "Every order earns a reward.",
              "title": "All products"
            },
            "specific": {
              "description": "Only orders containing a matching product earn a reward.",
              "title": "Selected products"
            }
          },
          "operator": {
            "between": "is between",
            "contains": "contains",
            "eq": "equals",
            "gt": "is greater than",
            "gte": "is at least",
            "in": "is one of",
            "lt": "is less than",
            "lte": "is at most",
            "neq": "does not equal",
            "not_in": "is not one of",
            "starts_with": "starts with"
          },
          "operatorLabel": "Match",
          "placeholder": {
            "name": "E.g. Eco Sneaker",
            "productId": "E.g. prod-123",
            "quantity": "E.g. 2",
            "sku": "E.g. WIDGET-BLUE-S",
            "totalPrice": "E.g. 99.80",
            "unitPrice": "E.g. 49.90"
          },
          "predicate": {
            "description": "Checked for each product in the order.",
            "label": "Which products?"
          },
          "purchaseOnly": "Choosing products is only available for the Sales goal.",
          "removeValue": "Remove this value",
          "saveError": "We could not save the products. Try again. If you exclude products, the reward must be a percentage or ranges. Check it in the “Rewards” step.",
          "scope": {
            "label": "Products covered"
          },
          "valueAt": "Value {{index}}",
          "valueToLabel": "Upper value",
          "valueToPlaceholder": "E.g. 150",
          "values": {
            "label": "Value"
          }
        },
        "referralChain": {
          "decrease": {
            "hint": "The direct ambassador gets this share of the reward. The ambassador above gets the same share of what is left, and so on. Enter a value from {{min}} to {{max}}.",
            "label": "Share for each level (%)",
            "outOfRange": "Enter a percentage from {{min}} to {{max}}.",
            "placeholder": "E.g. 80"
          },
          "disabledReason": {
            "decrease": "Enter a percentage from {{min}} to {{max}} to continue.",
            "levels": "Enter a number of levels from 1 to {{max}}, or leave it empty."
          },
          "enable": {
            "description": "The ambassador reward is also shared with the ambassadors who referred them, level by level.",
            "noExtraCost": "This does not cost you more. The ambassador reward is split, not increased.",
            "title": "Enable multi-level referral"
          },
          "maxLevels": {
            "hint": "Maximum number of levels that earn a reward, up to {{max}}. Leave empty to use 5.",
            "label": "Maximum levels",
            "placeholder": "E.g. 5"
          },
          "model": {
            "description": "When the reward is earned, it is split between the ambassador and the ambassadors above them.",
            "label": "How the reward is shared"
          },
          "noReferrer": "To turn this on, first set an ambassador reward in the “Rewards” step.",
          "preview": {
            "caption": "Shown for a full chain. If fewer ambassadors are above, the last one gets what is left.",
            "chainReward": "Multi-level reward",
            "direct": "Direct ambassador",
            "directReward": "Direct reward",
            "level": "Level {{n}} ambassador",
            "purchase": "Rewarded action",
            "rowDirect": "Direct",
            "rowLevel": "Level {{n}}",
            "tableAmount": "Amount",
            "tableLevel": "Level",
            "title": "How the reward is shared"
          },
          "subscription": "Multi-level referral is not available on subscription campaigns."
        },
        "reward": {
          "basis": {
            "basket": {
              "description": "The reward is calculated on the whole order total.",
              "title": "Whole order total"
            },
            "description": "Which amount the reward is calculated on.",
            "fixedNotAllowed": "A fixed amount does not work when you exclude products. Choose a percentage or ranges, or pick the products to include instead.",
            "label": "Calculated on",
            "lockedNote": "You are excluding products, so the reward is calculated only on the products that are not excluded.",
            "matchedItems": {
              "description": "The reward is calculated only on the products you selected.",
              "title": "Selected products only"
            }
          },
          "campaignType": {
            "description": "Who can earn a reward",
            "label": "Who qualifies",
            "referral": {
              "description": "Only rewards customers who were referred by an ambassador.",
              "title": "Referred customers only"
            }
          },
          "cpa": {
            "applyReco": "Use this split",
            "exampleFixed": "Example: each rewarded order pays {{ambassador}} to the ambassador and {{referee}} to the referred customer, whatever the order total.",
            "examplePercentage": "Example: for an order total of {{total}}, the ambassador gets {{ambassador}} and the referred customer gets {{referee}}.",
            "frakCommission": "Frak commission",
            "hint": "What one order costs you. Frak keeps {{percent}}% of it. You split the rest between the ambassador and the referred customer.",
            "hintReward": "What one reward costs you. Frak keeps {{percent}}% of it. You split the rest between the ambassador and the referred customer.",
            "reco": "We suggest: <highlight>80%</highlight> of the rewards for the ambassador, <highlight>20%</highlight> for the referred customer.",
            "rewardsDistributed": "Rewards paid",
            "splitMismatch": "The two rewards must add up to {{amount}}. Change one of them."
          },
          "disabledReason": {
            "expiry": "Enter the days without a payment, from 1 to 365, to continue.",
            "fixedNotAllowed": "Choose a percentage or ranges to continue.",
            "noCost": "Enter the cost to continue.",
            "noModel": "Choose a reward type to continue.",
            "periods": "Fix the plan periods to continue.",
            "stepAmount": "Enter the amount paid per reward to continue.",
            "stepDays": "Enter the days per reward, from 1 to 365, to continue.",
            "tiered": "Fill in every range."
          },
          "eligibility": {
            "description": "Which orders earn a reward",
            "label": "Eligible orders",
            "minPurchaseHint": "Enter 0 to accept any order total.",
            "minPurchaseLabel": "Minimum order total",
            "minPurchasePlaceholder": "E.g. 5"
          },
          "fixed": {
            "cpaLabel": "Cost per order",
            "cpaLabelReward": "Cost per reward",
            "cpaPlaceholder": "E.g. 10",
            "perOrderHint": "Paid once per order, not per product.",
            "percentOfPool": "{{percent}}% of the amount to share"
          },
          "lockup": {
            "description": "Wait before paying rewards, to protect you against refunds",
            "durationHint": "Enter 0 to pay rewards right after the order.",
            "durationLabel": "Payout delay (days)",
            "durationPlaceholder": "E.g. 14",
            "label": "Payout delay",
            "unit": "days"
          },
          "model": {
            "description": "How each reward is calculated",
            "fixed": {
              "description": "The same reward every time.",
              "title": "Fixed amount"
            },
            "label": "Reward type",
            "percentage": {
              "description": "The reward follows the order total.",
              "title": "% of the order total"
            },
            "salesOnly": "Only available for the Sales goal, because the amount depends on the order.",
            "tiered": {
              "description": "The higher the order total, the higher the reward.",
              "title": "Rewards by range"
            }
          },
          "percentage": {
            "cpaLabel": "Cost per order (% of the order total)",
            "cpaPlaceholder": "E.g. 10",
            "recipientHint": "% of the order total paid to this person.",
            "tooHigh": "The cost per order cannot be above 100%."
          },
          "recipient": {
            "ambassadorPlaceholder": "E.g. 6",
            "ambassadorReward": "Ambassador reward",
            "refereePlaceholder": "E.g. 2",
            "refereeReward": "Referred customer reward"
          },
          "saveError": "We could not save the reward. Try again. If you exclude products, choose a percentage or ranges.",
          "subscription": {
            "cpaLabelPercent": "Cost per reward (%)",
            "exclude": {
              "cardDescription": "Keep subscription orders out of this campaign",
              "description": "Orders that start or renew a subscription earn no reward.",
              "label": "Subscription orders",
              "title": "Exclude subscription orders"
            },
            "inactivity": {
              "description": "How long a subscriber can go without paying before the rewards left in their plan expire",
              "error": "Enter a whole number of days from 1 to 365.",
              "hint": "From 1 to 365 days. After this long without a payment, the rewards not paid yet expire and their amount goes back to the budget.",
              "label": "Days without a payment",
              "placeholder": "E.g. 90",
              "title": "Reward expiry",
              "unit": "days"
            },
            "percentHint": "% of each payment.",
            "percentStepHint": "% of the first payment, then of the amount paid per reward.",
            "periods": {
              "add": "Add a period",
              "collapse": "Collapse",
              "collapseLabel": "Collapse period: {{title}}",
              "description": "What each person receives along the plan. Select “Add a period” to change the reward along the way.",
              "expand": "Edit",
              "expandLabel": "Edit period: {{title}}",
              "hint": {
                "amount": "The plan ends with the last period, at reward {{max}} at most. Its full cost is set aside from your budget for each new subscriber.",
                "cycle": "The plan ends with the last period, at payment {{max}} at most. Its full cost is set aside from your budget for each new subscriber.",
                "duration": "The plan ends with the last period, at reward {{max}} at most. Its full cost is set aside from your budget for each new subscriber."
              },
              "issues": {
                "bounds": "A cost or a reward cannot be negative, and a percentage cannot go over 100%.",
                "edgeEmpty": "The first and last periods need a reward.",
                "firstMissing": "Everyone the plan rewards later also needs a reward in the first period: that is where their plan starts.",
                "range": {
                  "amount": "Each period must end on or after its first reward, and the plan cannot go past reward {{max}}.",
                  "cycle": "Each period must end on or after its first payment, and the plan cannot go past payment {{max}}.",
                  "duration": "Each period must end on or after its first reward, and the plan cannot go past reward {{max}}."
                }
              },
              "lastPlaceholder": "E.g. 12",
              "range": {
                "amount": "Rewards",
                "cycle": "Payments",
                "duration": "Rewards"
              },
              "remove": "Remove period: {{title}}",
              "summary": "{{title}} · Ambassador: {{ambassador}} · Referred customer: {{referee}}",
              "title": {
                "amount": {
                  "all": "All rewards",
                  "one": "Reward {{from}}",
                  "range": "Rewards {{from}} to {{to}}"
                },
                "cycle": {
                  "all": "All payments",
                  "one": "Payment {{from}}",
                  "range": "Payments {{from}} to {{to}}"
                },
                "duration": {
                  "all": "All rewards",
                  "one": "Reward {{from}}",
                  "range": "Rewards {{from}} to {{to}}"
                }
              },
              "toLabel": {
                "amount": "Last reward of the period",
                "cycle": "Last payment of the period",
                "duration": "Last reward of the period"
              },
              "toPlaceholder": "E.g. 3",
              "untilEnd": "Until the end of the plan ({{max}})",
              "when": {
                "day": "Day {{count}}",
                "first": "First payment",
                "paid": "{{amount}} paid",
                "renewal": "Renewal {{count}}"
              }
            },
            "scopeNotAllowed": "Subscription rewards do not work when you exclude products. Pick the products to include instead.",
            "stepAmount": {
              "error": "Enter an amount above 0.",
              "hint": "Counted on the payments after the first one, across all of the subscriber’s orders. Each time they have paid this much more, the next reward unlocks.",
              "label": "Amount paid per reward",
              "placeholder": "E.g. 30"
            },
            "stepBy": {
              "amount": {
                "description": "One reward each time a set amount is paid",
                "title": "Amount paid"
              },
              "cycle": {
                "description": "One reward per payment",
                "title": "Each renewal"
              },
              "description": "What unlocks each reward after the first payment",
              "duration": {
                "description": "One reward every set number of days of active subscription",
                "title": "Time subscribed"
              },
              "modelFallback": "Rewards switched to fixed amounts: this progression cannot pay a percentage.",
              "modelNotAllowed": "Not available with this reward progression",
              "percentEach": "Percentages now apply to each payment.",
              "percentFirstThenStep": "Percentages now apply to the first payment, then to the amount paid per reward.",
              "title": "Reward progression"
            },
            "stepDays": {
              "error": "Enter a whole number of days from 1 to 365.",
              "hint": "From 1 to 365 days. Each reward unlocks with the first payment made after this many more days of active subscription. A gap between two payments long enough to make rewards expire does not count.",
              "label": "Days per reward",
              "placeholder": "E.g. 30",
              "unit": "days"
            },
            "tieredUnavailable": "Not available for subscription campaigns",
            "totals": {
              "ambassador": "Ambassador",
              "cpa": "Cost per subscriber",
              "payments_one": "{{count}} payment",
              "payments_other": "{{count}} payments",
              "referee": "Referred customer",
              "title": "Plan totals per subscriber"
            },
            "unsupported": "This campaign’s subscription rewards use a setup this screen cannot show, so they stay as saved. To change them, create a new campaign."
          },
          "tiered": {
            "addTier": "Add a range",
            "basketRange": "Order total range ({{glyph}})",
            "cpaPlaceholder": "E.g. 5",
            "fromPlaceholder": "E.g. 0",
            "globalCpaTitle": "Cost per order",
            "incomplete": "Each range needs a start amount, an end amount (except the last one) and a cost per order above 0.",
            "inverted": "The end of each range must be higher than its start.",
            "overlap": "Ranges cannot overlap. Each range must start where the previous one ends.",
            "removeTier": "Remove range",
            "rewardPlaceholder": "E.g. 5",
            "rewardsRequired": "An order outside every range earns no reward. Each range needs a reward above 0 for both people.",
            "tierLabel": "Range {{n}}",
            "toPlaceholder": "E.g. 50",
            "unit": "Reward unit"
          },
          "trigger": {
            "create_referral_link": "Referral link created",
            "custom": "Registration",
            "game_join": "Game joined",
            "purchase": "Order placed",
            "referral": "Visit through a referral link",
            "referral_signup": "Sign-up through a referral link",
            "subscription": "Subscription started"
          },
          "triggeredOn": "Rewarded action: {{trigger}}",
          "value": {
            "description": "How much each person receives.",
            "label": "Reward amount"
          }
        },
        "stepper": {
          "decrease": "Decrease",
          "increase": "Increase"
        },
        "steps": {
          "basics": {
            "hint": "Name, store and currency",
            "label": "Campaign basics",
            "subtitle": "Name your campaign and choose the store it belongs to."
          },
          "budget": {
            "hint": "Amount, period and dates",
            "label": "Budget and schedule",
            "subtitle": "Set the campaign budget and its dates. Frak keeps 20% of the budget as its commission."
          },
          "goals": {
            "hint": "What earns a reward",
            "label": "Goal",
            "subtitle": "Choose the action that earns a reward."
          },
          "products": {
            "hint": "Products that earn a reward",
            "label": "Products",
            "subtitle": "Choose which products earn a reward. By default, every order counts."
          },
          "referralChain": {
            "hint": "Optional",
            "label": "Multi-level referral",
            "subtitle": "Also reward the ambassadors who referred your ambassador. This step is optional."
          },
          "reward": {
            "hint": "Amount and who receives it",
            "label": "Rewards",
            "subtitle": "Choose how rewards are calculated and who receives them."
          },
          "territory": {
            "hint": "Countries you target",
            "label": "Countries",
            "subtitle": "Choose the countries your campaign targets."
          },
          "validation": {
            "hint": "Check and publish",
            "label": "Review",
            "subtitle": "Check your campaign before you publish it. To change something, use the back arrow at the top left."
          }
        },
        "success": {
          "communicationGuide": "Communication guide (opens in a new tab)",
          "notifyBody": "The Frak ambassador community will receive a push notification on the app: “{{merchant}}” has just launched a new campaign. They can start sharing immediately.",
          "notifyTitle": "Frak ambassadors will be notified",
          "subtitle": "‘{{name}}’ is live.",
          "subtitleScheduled": "The campaign ‘{{name}}’ is published. It starts on {{date}}.",
          "tip1Desc": "Add a share button on the product page.",
          "tip1Title": "Product page",
          "tip2Desc": "Add the sharing banner right after checkout.",
          "tip2Title": "Order confirmation page",
          "tip3Desc": "Announce the campaign to your existing customers.",
          "tip3Title": "Email",
          "tipsSubtitle": "Mention the campaign in several places:",
          "tipsTitle": "Tell your customers",
          "title": "Campaign published",
          "viewAllCampaigns": "View all campaigns",
          "viewPerformance": "View campaign"
        },
        "territory": {
          "card": {
            "description": "Tick a continent to select all its countries, or open it to choose one by one.",
            "label": "Countries",
            "noResults": {
              "clear": "Clear search",
              "description": "No country matches “{{query}}”.",
              "title": "No country found"
            },
            "placeholder": "Choose countries",
            "remove": "Remove {{country}}",
            "required": "Choose at least one country",
            "search": "Search"
          },
          "continueHint": "Choose at least one country to continue.",
          "special": {
            "description": "Campaigns on these topics are not supported yet. Leave all of them unticked.",
            "label": "Special categories",
            "notSupported": "This category is not supported yet. Untick it to continue.",
            "options": {
              "credit": {
                "description": "Credit card offers, car loans, long-term financing or similar offers.",
                "title": "Credit"
              },
              "housing": {
                "description": "Real estate listings, home insurance, mortgages or similar offers.",
                "title": "Housing"
              },
              "jobs": {
                "description": "Job offers, internships, professional certification programs or similar offers.",
                "title": "Jobs"
              },
              "social": {
                "description": "Social issues, elections, political figures or campaigns.",
                "title": "Social, electoral or political issues"
              }
            }
          }
        },
        "validation": {
          "ambassador": "Ambassador: {{value}}",
          "budgetAmount": "Budget amount",
          "budgetBreakdown": "Rewards: {{distributed}}{{currency}} · Frak: {{frak}}{{currency}}",
          "budgetPeriod": "Budget period",
          "campaignTitle": "Campaign title",
          "frak": "Frak: {{value}}",
          "goal": "Campaign goal",
          "lockupNone": "No delay",
          "lockupValue": "{{count}} days",
          "lockupValue_one": "{{count}} day",
          "lockupValue_other": "{{count}} days",
          "minPurchase": "Minimum order total",
          "minPurchaseNone": "None",
          "multiLevel": "Multi-level referral",
          "multiLevelOn_one": "{{count}} level, {{percent}}% per level",
          "multiLevelOn_other": "{{count}} levels, {{percent}}% per level",
          "noEndDate": "No end date",
          "off": "Off",
          "on": "On",
          "products": "Products",
          "productsAdvanced": "Custom selection",
          "productsAll": "All products",
          "providerRequired": "Connect Recharge before publishing a subscription campaign: open the “Connections” tab of your store, connect Recharge, then select “Publish” again. Your campaign is saved as a draft.",
          "publishError": "We could not publish the campaign. If the 2-step verification window opened, finish it and select “Publish” again. Otherwise check each step, then try again. If it keeps failing, email hello@frak-labs.com.",
          "publishNote": "Publishing does not charge you. Rewards are paid from your budget.",
          "referee": "Referred customer: {{value}}",
          "rewardBasis": "Reward calculated on",
          "rewardLockup": "Payout delay",
          "rewards": "Rewards",
          "schedule": "Schedule",
          "specialCategories": "Special categories",
          "startImmediately": "Start immediately",
          "store": "Store",
          "subscription": {
            "inactivity": "Reward expiry",
            "inactivityHint": "Unpaid rewards go back to the budget",
            "inactivityValue_one": "{{count}} day without a payment",
            "inactivityValue_other": "{{count}} days without a payment",
            "lockupValue_one": "{{count}} day after each payment",
            "lockupValue_other": "{{count}} days after each payment",
            "minPurchase": "Minimum first payment",
            "planCpa": "Cost per subscriber",
            "planCpaSplit": "Ambassador: {{referrer}} · Referred customer: {{referee}} · Frak commission: {{commission}}",
            "planEnd": {
              "amount": "Plan ends at reward {{step}}",
              "cycle": "Plan ends at payment {{step}}",
              "duration": "Plan ends at reward {{step}}"
            },
            "progression": {
              "amount": "Every {{amount}} paid after the first payment",
              "cycle": "Each renewal",
              "duration_one": "Every day subscribed",
              "duration_other": "Every {{count}} days subscribed",
              "label": "Reward progression"
            },
            "triggerHint": "First payment of a Recharge subscription",
            "unchanged": "Custom subscription rewards, kept as saved"
          },
          "subscriptionOrders": "Subscription orders",
          "subscriptionOrdersExcluded": "Excluded",
          "targetCpa": "Cost per order",
          "targetCpaReward": "Cost per reward",
          "territories": "Countries",
          "tierRange": "{{from}} {{currency}} to {{to}} {{currency}}: {{cost}}",
          "tierRangeOpen": "{{from}} {{currency}} and above: {{cost}}",
          "tieredTiers": "{{count}} ranges",
          "tieredTiers_one": "{{count}} range",
          "tieredTiers_other": "{{count}} ranges",
          "trigger": "Rewarded action",
          "whoQualifies": "Referred customers only"
        }
      },
      "details": {
        "close": "Close campaign details",
        "config": {
          "budget": {
            "amountLabel": "Amount",
            "cancel": "Cancel",
            "edit": "Edit limit",
            "error": "The limit was not saved. Try again.",
            "none": "No campaign limit set.",
            "period": {
              "daily": "Daily limit",
              "global": "Total limit",
              "monthly": "Monthly limit",
              "weekly": "Weekly limit"
            },
            "periodLabel": "Limit period",
            "save": "Save",
            "title": "Campaign limit"
          },
          "conditions": {
            "all": "All of the following",
            "and": "and",
            "any": "Any of the following",
            "description": "Extra rules that must be met for the reward to apply.",
            "field": {
              "purchase_amount": "Order total",
              "purchase_matchedAmount": "Eligible products total",
              "purchase_matchedQuantity": "Eligible products quantity"
            },
            "no": "No",
            "none": "No extra conditions. Every qualifying action earns a reward.",
            "noneOf": "None of the following",
            "operator": {
              "between": "is between",
              "contains": "contains",
              "ends_with": "ends with",
              "eq": "equals",
              "exists": "is set",
              "gt": "is greater than",
              "gte": "is at least",
              "in": "is one of",
              "lt": "is less than",
              "lte": "is at most",
              "neq": "does not equal",
              "not_exists": "is not set",
              "not_in": "is not one of",
              "starts_with": "starts with"
            },
            "referralOnly": "Referred customers only",
            "subscriptionsExcluded": "Subscription orders excluded",
            "title": "Conditions",
            "yes": "Yes"
          },
          "limits": {
            "lockup": "Payout delay",
            "lockupNone": "No delay",
            "lockupValue": "{{duration}} before the reward is paid",
            "maxRewardsPerUser": "Maximum rewards per person (this campaign)",
            "merchantMaxRewardsPerUser": "Maximum rewards per person (all campaigns)",
            "pendingExpiration": "Reward claim window",
            "pendingExpirationValue_one": "{{count}} day to claim",
            "pendingExpirationValue_other": "{{count}} days to claim",
            "title": "Limits and timing",
            "unlimited": "Unlimited"
          },
          "productScope": {
            "all": "All products. Every qualifying order earns a reward.",
            "description": "The campaign only applies when the order contains a matching product.",
            "title": "Products covered"
          },
          "rewards": {
            "base": {
              "matched_items_amount": "the eligible products total",
              "purchase_amount": "the order total"
            },
            "bounds": "Between {{min}} and {{max}} {{currency}}",
            "boundsMax": "Up to {{max}} {{currency}}",
            "boundsMin": "At least {{min}} {{currency}}",
            "chaining": "Multi-level referral",
            "chainingDetail": "Each level gets {{decay}}% of what is left, up to {{depth}} levels.",
            "chainingDetailNoDepth": "Each level gets {{decay}}% of what is left, with no level limit.",
            "empty": "No rewards configured yet.",
            "fixed": "{{amount}} {{currency}}",
            "percentage": "{{percent}}% of {{base}}",
            "percentageOfStep": "{{percent}}% of {{amount}} paid",
            "percentageThenStep": "{{percent}}% of the first payment, then of {{amount}} paid",
            "recipient": {
              "referee": "Referred customer",
              "referrer": "Ambassador"
            },
            "recipientHint": {
              "referee": "The customer who came through the link",
              "referrer": "The person who shared and brought in the customer"
            },
            "tierField": {
              "purchase.amount": "the order total",
              "purchase.matchedAmount": "the eligible products total",
              "purchase.matchedQuantity": "the eligible products quantity"
            },
            "tierPercent": "{{percent}}%",
            "tierRow": "{{range}} → {{amount}} {{currency}}",
            "tiered": "Reward by range, based on {{field}}",
            "title": "Rewards"
          },
          "schedule": {
            "cancel": "Cancel",
            "edit": "Edit dates",
            "endBeforeStart": "The end date must be after the start date",
            "error": "The dates were not saved. Try again.",
            "expires": "End date",
            "immediate": "Immediately",
            "noExpiration": "No end date",
            "notPublished": "Not published yet",
            "published": "Published on",
            "save": "Save",
            "startHint": "The start date can only be moved later.",
            "starts": "Start date",
            "title": "Dates"
          },
          "subscription": {
            "conditionsDescription": "Checked on the first payment of the subscription.",
            "countedPayments": "Payments counted",
            "countedPaymentsValue": "Over {{amount}}, refunds excluded",
            "firstPaymentAmount": "First payment amount",
            "firstReward": "First reward",
            "firstRewardValue": "At the first payment",
            "inactivity": "Reward expiry",
            "inactivityValue_one": "{{count}} day without a payment",
            "inactivityValue_other": "{{count}} days without a payment",
            "lockupValue": "{{duration}} after each payment",
            "nextRewards": "Next rewards",
            "planEnd": "Plan end",
            "planEndValue": {
              "amount": "At reward {{step}}",
              "cycle": "At payment {{step}}",
              "duration": "At reward {{step}}"
            },
            "productsAll": "All products. Each new subscription starts a reward plan.",
            "progression": {
              "label": "Reward progression"
            },
            "title": "Subscription rewards",
            "trigger": "A customer starts a Recharge subscription",
            "triggerDescription": "Each new subscription starts a reward plan, paid out as the payments come in."
          },
          "targeting": {
            "allTerritories": "All countries",
            "goal": "Campaign goal",
            "goalValue": {
              "awareness": "Awareness",
              "registration": "Registration",
              "retention": "Retention",
              "sales": "Sales",
              "subscription": "Subscriptions",
              "traffic": "Traffic"
            },
            "specialCategories": "Special ad categories",
            "specialCategoryValue": {
              "credit": "Credit",
              "housing": "Housing",
              "jobs": "Employment",
              "social": "Social, elections or politics"
            },
            "territories": "Countries",
            "title": "Targeting"
          },
          "trigger": {
            "create_referral_link": "An ambassador creates a share link",
            "custom": "A custom action is tracked",
            "description": "The action that earns a reward.",
            "game_join": "A customer joins a Frak Game",
            "purchase": "A customer places an order",
            "referral": "A referral is completed",
            "referral_signup": "A referred customer creates their Frak account",
            "title": "What earns a reward"
          }
        },
        "cpa": {
          "ambassador": "Ambassador",
          "costPerAction": "per order",
          "frak": "Frak",
          "legendItem": "{{label}}: {{amount}} ({{percent}})",
          "referee": "Referred customer",
          "title": "Cost per order breakdown"
        },
        "economic": {
          "attributedGMV": "Sales generated",
          "attributedGMVSub": "Total of the orders made through this campaign",
          "avgBasketSub": "Per order generated by this campaign",
          "avgBasketValue": "Average order total",
          "cheaperThanMeta": "{{percent}} cheaper than Meta",
          "conversionsCpa": "Orders: {{conversions}}. Cost per order: {{cpa}}.",
          "conversionsCpaMeta": "Orders: {{conversions}}. Estimated cost per order on Meta: {{cpa}}.",
          "equivalentMeta": "Estimated cost on Meta",
          "frakTag": "(Frak)",
          "savedVsMeta": "{{amount}} saved compared with Meta",
          "title": "What you paid vs Meta Ads (estimate)",
          "yourSpend": "Your spend"
        },
        "efficiency": {
          "ambassadors": "Return on spend",
          "avgRewardEarned": "Average reward earned",
          "ofCampaignRev": "Share of the campaign's sales: {{wallet}}",
          "perActiveAmbassador": "Per active ambassador",
          "revenueBudgetSpent": "Sales generated compared with what you spent",
          "title": "Campaign efficiency",
          "topPerformer": "Best ambassador"
        },
        "export": "Export (not available yet)",
        "stats": {
          "activeUsers": "Active ambassadors",
          "ambassadors": "Ambassadors",
          "clicksToPurchase": "From click to order",
          "refereesConverted": "Referred customers who ordered",
          "registered": "Registered",
          "sharedAtLeastOnce": "Shared at least once",
          "total": "total"
        },
        "subscription": {
          "livePlans": "Live plans",
          "livePlansSub": "Subscribers with rewards still to pay",
          "paid": "Paid",
          "paidSub": "Already paid or on its way to recipients",
          "reserved": "Set aside",
          "reservedSub": "Set aside for rewards not paid yet",
          "stepsPaid": "Rewards paid",
          "stepsPaidSub": "Plan rewards paid out so far",
          "title": "Subscriptions"
        },
        "subtitle": {
          "ambassadors_one": "{{count}} ambassador",
          "ambassadors_other": "{{count}} ambassadors"
        },
        "tabs": {
          "ambassadors": "Ambassadors",
          "configuration": "Configuration",
          "funnelRoi": "Results"
        },
        "top": {
          "earned": "Earned",
          "empty": "No ambassador to show yet.",
          "generatedRevenue": "Sales generated",
          "rank": "#",
          "sales": "Orders",
          "shares": "Shares",
          "title": "Top ambassadors",
          "wallet": "Ambassador"
        }
      },
      "empty": {
        "filtered": "No campaign matches these filters. Select “Reset filters” to see all your campaigns.",
        "none": "No campaign yet. Create your first one to reward your ambassadors."
      },
      "filter": {
        "dateRange": "Date range",
        "reset": "Reset filters",
        "tabsLabel": "Filter campaigns by status"
      },
      "overview": {
        "empty": {
          "noData": "No data yet. Choose a longer period or wait for the first shares."
        },
        "footer": {
          "viewAll": "View all campaigns"
        },
        "funnel": {
          "global": "Customer journey, all campaigns: {{variant}}",
          "steps": {
            "brandPageOpened": "App listing opened",
            "converted": "Orders",
            "explorerImpressions": "Seen in the Frak app",
            "linkShared": "Link shared",
            "referred": "Referred customers",
            "shareCtaSeen": "Share button seen",
            "shareInitiated": "Share started"
          },
          "walletFrak": "Frak app",
          "website": "Website"
        },
        "kpi": {
          "ambassadors": "Ambassadors",
          "approximate": "Estimate",
          "avgCpa": "Average cost per order",
          "descriptorAllCampaigns": "All campaigns",
          "descriptorTotal": "total",
          "noData": "No data yet",
          "revenue": "Sales generated",
          "shares": "Shares",
          "sharingRate": "Sharing rate"
        },
        "projected": {
          "actual": "Sales so far",
          "forecast": "Forecast",
          "subtitle": "The forecast extends the last 3 periods.",
          "title": "Sales so far, plus forecast"
        },
        "purchases": {
          "avgPerMonth": "{{value}}\nper month",
          "title": "Orders generated",
          "tooltip": "Orders"
        },
        "sharing": {
          "device": "Device",
          "platform": "Platform",
          "sources": {
            "desktop": "Desktop",
            "merchantSite": "Your store",
            "mobile": "Mobile",
            "other": "Other",
            "tablet": "Tablet",
            "walletApp": "Frak app"
          },
          "title": "Sharing by source"
        },
        "statusLegend": {
          "title": "Status"
        },
        "top": {
          "empty": "No campaign to show yet.",
          "name": "Campaign name",
          "rank": "#",
          "title": "Top campaigns"
        }
      },
      "resources": {
        "affiliateReport": "the affiliate report",
        "config": "the campaign settings",
        "details": "the campaign results",
        "list": "your campaigns",
        "overview": "the campaigns overview"
      },
      "rowMenu": {
        "archive": "Archive",
        "ariaActions": "Actions for {{name}}",
        "delete": "Delete",
        "edit": "Edit campaign",
        "openPerformance": "View results",
        "pause": "Pause",
        "resume": "Resume",
        "viewParameters": "View settings"
      },
      "status": {
        "active": "Active",
        "archived": "Archived",
        "draft": "Draft",
        "ended": "Ended",
        "paused": "Paused",
        "unknown": "Status unavailable"
      },
      "table": {
        "budgetSpend": "Budget & Spend",
        "campaign": "Campaign",
        "ctr": "CTR",
        "endDate": "End date",
        "noEndDate": "No end date",
        "published": "Published",
        "revenue": "Revenue",
        "rewards": "Number of rewards",
        "sharingRate": "Sharing rate",
        "status": "Status"
      },
      "tabs": {
        "active": "Active",
        "all": "All",
        "archived": "Archived",
        "draft": "Draft",
        "ended": "Ended",
        "paused": "Paused"
      }
    },
    "common": {
      "cancel": "Cancel",
      "clearAll": "Clear all",
      "close": "Close",
      "copied": "Copied",
      "copy": "Copy",
      "dateField": {
        "openCalendar": "Open calendar",
        "placeholder": "dd/mm/yyyy"
      },
      "dateRange": {
        "clear": "Clear",
        "label": "Date range",
        "presets": {
          "last30": "Last 30 days",
          "last7": "Last 7 days",
          "last90": "Last 90 days",
          "thisMonth": "This month"
        }
      },
      "hidePassword": "Hide password",
      "pagination": {
        "label": "Pagination",
        "morePages": "More pages",
        "next": "Go to next page",
        "previous": "Go to previous page",
        "showing": "Showing {{from}} to {{to}} of {{total}}"
      },
      "search": {
        "placeholder": "Search"
      },
      "showPassword": "Show password",
      "stepper": {
        "label": "Step {{number}}: {{title}}, {{status}}",
        "status": {
          "completed": "completed",
          "current": "current",
          "upcoming": "upcoming"
        }
      },
      "table": {
        "empty": "Nothing to show yet. If you use filters, reset them."
      }
    },
    "customize": {
      "ambassador": {
        "accent": {
          "automatic": "Automatic",
          "hint": "Leave empty to use your theme's button color. The text on the buttons switches between black and white by itself.",
          "invalid": "Enter a color as #rrggbb",
          "label": "Button color"
        },
        "description": "The photo and texts of your ambassador page. An empty field keeps the default text.",
        "fields": {
          "faq1Answer": "Answer 1",
          "faq1Question": "Question 1",
          "faq2Answer": "Answer 2",
          "faq2Question": "Question 2",
          "faq3Answer": "Answer 3",
          "faq3Question": "Question 3",
          "faq4Answer": "Answer 4",
          "faq4Question": "Question 4",
          "faq5Answer": "Answer 5",
          "faq5Question": "Question 5",
          "heroCtaLabel": "Top button",
          "heroLede": "Intro",
          "heroRewardCaption": "Caption on the reward card",
          "heroTitle": "Headline",
          "referralCtaLabel": "Share button",
          "rewardCtaLabel": "Reward button",
          "rewardHeading": "Reward heading",
          "rewardLede": "Reward intro"
        },
        "fullPreview": "See the whole page",
        "fullPreviewDescription": "Phone preview of the whole ambassador page",
        "groups": {
          "buttons": "Button labels",
          "faq": "Frequently asked questions",
          "hero": "Headline and intro",
          "reward": "Reward wording"
        },
        "photo": {
          "custom": "Other image",
          "customHint": "Shown in a 4:5 frame: pick an image where people stay in the middle.",
          "default": "App listing image",
          "defaultHint": "Uses the main cover image of your app listing.",
          "label": "Main photo",
          "noExplorerHint": "Your app listing has no cover image yet, so the page shows no photo.",
          "none": "No photo"
        },
        "preview": "Preview of the top of the page",
        "title": "Ambassador page",
        "tokenHint": "You can insert {BRAND} (your store name) and {REWARD} (the campaign reward).",
        "tonePresets": {
          "casual": "Casual",
          "classic": "Classic",
          "earnings": "Earnings",
          "trust": "Trust"
        }
      },
      "components": {
        "advanced": "Advanced settings",
        "banner": "Banner",
        "bannerGroups": {
          "inapp": "Open in browser",
          "pending": "Unclaimed reward",
          "referral": "Referral"
        },
        "buttonShare": "Share button",
        "description": "A placement is a specific spot on your store where you want a different style or text.",
        "fields": {
          "badgeText": "Badge text",
          "claimCtaText": "Claim button text",
          "css": "Style code (CSS)",
          "ctaNoRewardText": "Button text (no reward)",
          "ctaText": "Button text",
          "inappCta": "Open in browser button text",
          "inappDescription": "Open in browser description",
          "inappTitle": "Open in browser title",
          "noRewardText": "Button text (no reward)",
          "pendingCta": "Unclaimed reward button text",
          "pendingDescription": "Unclaimed reward description",
          "pendingTitle": "Unclaimed reward title",
          "refereeNoRewardText": "Message to referred customers (no reward)",
          "refereeText": "Message to referred customers",
          "referralCta": "Referral button text",
          "referralDescription": "Referral description",
          "referralTitle": "Referral title",
          "referrerNoRewardText": "Message to ambassadors (no reward)",
          "referrerText": "Message to ambassadors",
          "text": "Button text"
        },
        "image": {
          "description": "Replace the default gift icon with your own image.",
          "hint": "Paste an image URL or upload one below.",
          "label": "Illustration"
        },
        "pendingTokensHint": "Shown to visitors with an unclaimed reward. You can insert: {REWARD}, {DAYS}, {DATE}.",
        "postPurchase": "After checkout",
        "postPurchaseGroups": {
          "referee": "Message to referred customers",
          "referrer": "Message to ambassadors",
          "shared": "Badge and button"
        },
        "postPurchasePreview": {
          "referee": "Referred customer view",
          "referrer": "Ambassador view"
        },
        "preview": "Preview",
        "rewardKind": {
          "all": "All rewards",
          "hint": "A choice here takes priority over the page’s own setting. A product sold only as a subscription shows its subscription reward, or the regular reward if it has none. A product sold only once never shows a subscription reward. Keep “All rewards” for pages that offer both.",
          "label": "Rewards shown",
          "purchase": "One-time purchases only",
          "subscription": "Subscriptions only"
        },
        "rewardToken": {
          "copy": "Copy {REWARD}",
          "hint": "You can insert <token>{REWARD}</token> in any text. It shows the current campaign reward."
        },
        "style": {
          "background": "Background",
          "borderColor": "Border color",
          "borderWidth": "Border thickness (px)",
          "boxMargin": "Margin",
          "boxPadding": "Inner margin",
          "case_capitalize": "Capitalized",
          "case_lowercase": "lowercase",
          "case_none": "As typed",
          "case_theme": "From theme",
          "case_uppercase": "UPPERCASE",
          "clear": "Reset",
          "clearAll": "Reset all",
          "defaultTierHint": "These settings apply to every share button on a page as soon as one of them is set up with a placement. Otherwise the page keeps your theme's style.",
          "groupColors": "Colors and border",
          "inheritNotice": "The share button is shown inside your store and uses your theme's button style (font, rounded corners, hover and focus). What you set here only replaces the settings you change, so the real button may differ from this preview.",
          "linkMargin": "Link all margins",
          "linkPadding": "Link all inner margins",
          "look": "Look",
          "look_custom": "Custom",
          "look_outline": "Outline",
          "look_solid": "Solid",
          "look_theme": "My theme",
          "marginBottom": "Bottom margin",
          "marginLeft": "Left margin",
          "marginRight": "Right margin",
          "marginTop": "Top margin",
          "none": "None",
          "paddingBottom": "Bottom inner margin",
          "paddingLeft": "Left inner margin",
          "paddingRight": "Right inner margin",
          "paddingTop": "Top inner margin",
          "section": "Visual settings",
          "size": "Size",
          "size_l": "Large",
          "size_m": "Medium",
          "size_s": "Small",
          "spacing": "Spacing",
          "swatchLabel": "Color picker: {{label}}",
          "textCase": "Capital letters",
          "textColor": "Color",
          "textSize": "Text size (px)",
          "textWeight": "Boldness",
          "title": "Button style",
          "unitMargin": "Margin unit",
          "unitPadding": "Inner margin unit",
          "weight_400": "Regular",
          "weight_500": "Medium",
          "weight_600": "Semi-bold",
          "weight_700": "Bold",
          "weight_theme": "From theme"
        },
        "targetInteraction": {
          "error": "Maximum length is 200 characters",
          "hint": "Name of the action that earns a reward on this placement, such as purchase_completed or signup.",
          "label": "Rewarded action"
        },
        "title": "Frak elements on your store"
      },
      "globalCss": {
        "description": "Style code (CSS) applied to every Frak element in every placement. The CSS of a placement can override it.",
        "title": "CSS for all placements",
        "toggle": "Custom CSS"
      },
      "identity": {
        "currency": {
          "auto": "Auto",
          "hint": "Currency used to show amounts to customers. Rewards are still paid in {{token}}.",
          "label": "Display currency"
        },
        "description": "What your customers see in Frak buttons and banners.",
        "displayed": {
          "description": "When off, no Frak element appears on your store.",
          "title": "Show Frak on my store"
        },
        "homepage": {
          "hint": "Your website address. It opens when a customer clicks your name.",
          "invalid": "Enter a valid URL (https://…)",
          "label": "Homepage link"
        },
        "lang": {
          "auto": "Auto (browser language)",
          "en": "English",
          "fr": "Français",
          "hint": "Language of the Frak texts. With Auto, we use the customer's browser language.",
          "label": "Language"
        },
        "logo": {
          "hint": "Shown next to your name on Frak buttons and banners.",
          "label": "Logo"
        },
        "name": {
          "hint": "Left empty, your store's name is used.",
          "label": "Display name"
        },
        "title": "How customers see your store"
      },
      "placements": {
        "add": "+ Add a placement",
        "css": {
          "description": "Style code (CSS) for this placement only. It applies to every Frak element in this placement.",
          "title": "CSS of placement {{placementId}}"
        },
        "delete": {
          "action": "Delete {{placementId}}",
          "cancel": "Cancel",
          "confirm": "Delete placement",
          "description": "This removes every setting of placement {{placementId}}.",
          "dialogTitle": "Delete placement",
          "hint": "This removes every setting of this placement.",
          "title": "Delete placement {{placementId}}"
        },
        "dialog": {
          "cancel": "Cancel",
          "create": "Create placement",
          "errorExists": "This placement already exists.",
          "errorFormat": "Use 3 to 16 characters: letters, numbers, _ or -.",
          "errorMax": "Maximum 10 placements allowed.",
          "hint": "Choose a unique name of 3 to 16 characters.",
          "title": "Create placement"
        },
        "globalDefault": "Global default",
        "label": "Placement"
      },
      "propagationHint": "A saved change can take up to 10 minutes to appear on your storefront.",
      "rewardReminder": {
        "description": "Shows customers who earned a reward but have no Frak wallet yet a small reminder with the amount and the days left before it expires. A reward that is never claimed is never paid. Other visitors never see it.",
        "enabled": "Show the reward reminder",
        "fields": {
          "cta": "Button text",
          "description": "Description",
          "title": "Title"
        },
        "position": {
          "label": "Position",
          "left": "Left",
          "right": "Right"
        },
        "title": "Reward reminder",
        "tokensHint": "You can insert: {REWARD} (the reward), {DAYS} (days left), {DATE} (the date), {BRAND} (your store name). An empty field keeps the default text."
      },
      "save": "Save",
      "sharing": {
        "description": "The title and text shown when a customer shares through their phone or messaging app.",
        "fields": {
          "text": {
            "hint": "Sent alongside the shared link.",
            "label": "Share text"
          },
          "title": {
            "hint": "Used as the subject in email and as the preview header.",
            "label": "Share title"
          }
        },
        "preview": "Preview",
        "title": "Share message"
      },
      "wordingLang": {
        "default": "All languages"
      }
    },
    "dashboard": {
      "actions": {
        "edit": "Edit store",
        "manageBudget": "Manage budget"
      },
      "empty": {
        "description": "Add your store to create your first campaign.",
        "title": "Welcome to Frak"
      }
    },
    "errors": {
      "auth": {
        "invalidCode": "This code is wrong or has expired. Check it or ask for a new one.",
        "invalidMethod": "This option isn't available. Pick another way to confirm.",
        "invalidTwoFactorCode": "This code is wrong or has expired. Check it or ask for a new one.",
        "invalidTwoFactorProof": "The verification failed. Try again.",
        "otpThrottled": "Too many tries. Wait {{seconds}} seconds, then try again.",
        "unavailable": "Something went wrong, on our side or with your connection. Try again in a moment."
      },
      "boundary": {
        "goBack": "Go back",
        "message": "This page could not be displayed. Try again. If it keeps happening, email hello@frak-labs.com.",
        "retry": "Try again",
        "retryAria": "Try again to reload this content",
        "technicalDetails": "Technical details (development only)"
      },
      "campaign": {
        "back": "Back to campaigns",
        "message": "This campaign does not exist, or you do not have access to it.",
        "title": "Campaign not found"
      },
      "campaignCreate": {
        "back": "Back to the dashboard",
        "message": "The campaign was not created. Try again. If it keeps failing, email hello@frak-labs.com.",
        "title": "Could not create the campaign"
      },
      "critical": {
        "back": "Go to the dashboard",
        "message": "Try again. If it keeps happening, email hello@frak-labs.com.",
        "title": "The dashboard could not load"
      },
      "dataLoad": {
        "message": "We could not load {{resourceName}}. Check your connection and try again.",
        "resource": {
          "affiliateReport": "the TakeAds report",
          "campaignConfig": "the campaign settings",
          "campaignOverview": "the campaign overview",
          "campaigns": "campaigns",
          "default": "the data",
          "members": "members"
        },
        "title": "Could not load the data"
      },
      "generic": {
        "title": "Something went wrong"
      },
      "linkWallet": {
        "generic": "We could not link your wallet. Try again. If it keeps failing, email hello@frak-labs.com.",
        "signatureCancelled": "You closed the Frak wallet window. Nothing was linked. Try again when you're ready.",
        "stepUpRequired": "We need to check it's you first. Confirm your identity, then try again.",
        "walletTaken": "This Frak wallet is already linked to another account. Use a different wallet, or log in with the account that has it."
      },
      "merchantCreate": {
        "back": "Back to the dashboard",
        "message": "The store was not added. Try again. If it keeps failing, email hello@frak-labs.com.",
        "title": "Could not add the store"
      },
      "merchantNotFound": {
        "back": "Back to the dashboard",
        "message": "This store does not exist, or you do not have access to it.",
        "title": "Store not found"
      },
      "notFound": {
        "action": "Go to the dashboard",
        "description": "This page does not exist or has moved.",
        "title": "Page not found"
      },
      "pushCreate": {
        "back": "Back to members",
        "message": "The notification was not created. Try again. If it keeps failing, email hello@frak-labs.com.",
        "title": "Could not create the push notification"
      }
    },
    "forms": {
      "currencySelector": {
        "circleDescription": "US dollars. For customers who already use crypto apps and exchanges.",
        "moneriumDescription": "Euros. Your customers can send their rewards to their bank account. Best choice if they don't use crypto.",
        "recommendedTooltip": "Recommended"
      },
      "multiSelect": {
        "clear": "Clear",
        "close": "Close",
        "noResults": "No results found.",
        "placeholder": "Select options",
        "search": "Search...",
        "selectedCount_one": "{{count}} selected",
        "selectedCount_other": "{{count}} selected"
      }
    },
    "funding": {
      "addFunds": {
        "afterPay": "After you pay, come back here to see your budget.",
        "balanceLabel": "Current budget",
        "forStore": "Funds go to {{domain}}.",
        "stripe": "Add funds with Stripe",
        "testTokens": "Add test funds"
      },
      "budget": {
        "actions": {
          "amountPlaceholder": "New spending limit",
          "cancel": "Cancel",
          "confirm": "Confirm",
          "increaseLimit": "Increase spending limit",
          "limitHint": "The most Frak can pay out as rewards. Keep it at or above 'Available for rewards'.",
          "withdraw": "Withdraw",
          "withdrawCta": "Withdraw funds",
          "withdrawHint": "You can withdraw up to the amount available for rewards. The funds go to your Frak wallet, which opens so you can confirm.",
          "withdrawLocked": "To withdraw, turn “Pay rewards” off first.",
          "withdrawPlaceholder": "Max {{amount}}",
          "withdrawTooltip": "Sends your available funds to your Frak wallet. You can only withdraw while rewards are paused."
        },
        "addFunds": "Add funds",
        "allowanceTooltip": "Spending limit: {{amount}}",
        "breakdown": {
          "distributable": "Available for rewards",
          "frakFee": "Frak fees ({{rate}}%)",
          "vat": "VAT ({{rate}}%)"
        },
        "currencyName": {
          "dollars": "US dollars",
          "euros": "Euros"
        },
        "distributing": "Pay rewards",
        "distributingHintOff": "No reward is paid while this is off. You can withdraw your funds.",
        "distributingHintOn": "Frak pays rewards from your budget through your active campaigns.",
        "emptyWarning": "Your budget is empty. Active campaigns can't pay rewards until you add funds.",
        "intro": "Your budget is the money Frak uses to pay rewards to your ambassadors.",
        "limitTooLow": "Frak can only pay up to your limit. Raise it to use your whole budget.",
        "noFundsCaption": "No funds yet.",
        "noLimit": "No spending limit",
        "sectionLabel": "Reward budget",
        "status": {
          "actionNeeded": "Limit too low",
          "active": "Active",
          "currencyStopped": "Stopped in this currency",
          "paused": "Rewards paused"
        },
        "totalExclVat": "Total with Frak fees. Only 'Available for rewards' below can be used.",
        "totalInclVat": "Total with VAT and Frak fees. Only 'Available for rewards' below can be used.",
        "walletlessPayRewards": "“Pay rewards” needs a linked Frak wallet. Link it with the card below."
      },
      "error": "We could not load your budget. Check your connection and try again.",
      "errors": {
        "action": "The action did not go through. If you closed the Frak wallet window, try again. If it keeps failing, email hello@frak-labs.com."
      },
      "header": {
        "addFundsDescription": "You pay on Stripe, in a new tab. The amount includes Frak fees, and VAT if it applies to you.",
        "addFundsTitle": "Add funds",
        "back": "Back",
        "budgetTitle": "Manage budget",
        "close": "Close"
      },
      "legacy": {
        "description": "Your old budget still holds funds. Move them to your new budget to keep paying rewards. You confirm once in your Frak wallet.",
        "migrate": "Move funds",
        "pending": "Pending rewards (not moved)",
        "title": "Move funds from your old budget",
        "totalBalance": "Total in old budget",
        "walletless": "Your old budget still holds {{amount}}. Link your Frak wallet to move it.",
        "withdrawable": "Available to move"
      },
      "linkWallet": {
        "cta": "Link wallet",
        "description": "You need it to turn “Pay rewards” on or off, change the spending limit and withdraw funds. Adding funds works without it.",
        "title": "Link your Frak wallet"
      },
      "pause": {
        "title": "Stop rewards in this currency"
      },
      "pending": "Confirm in your Frak wallet if it is open. This screen updates once the change is saved.",
      "retry": "Try again",
      "setup": {
        "cta": "Set up budget",
        "description": "Set up your reward budget. This can take a moment, so keep this window open. Then you can add funds.",
        "pending": "Setting up your budget..."
      },
      "walletPrompt": {
        "migrate": {
          "description": "Move the available funds from your old budget to your new budget.",
          "title": "Move funds"
        },
        "payRewardsOff": {
          "description": "Stop paying rewards from your budget.",
          "title": "Turn off “Pay rewards”"
        },
        "payRewardsOn": {
          "description": "Allow Frak to pay rewards from your budget.",
          "title": "Turn on “Pay rewards”"
        },
        "revokeLimit": {
          "description": "Set the spending limit to zero. No reward is paid in this currency until you raise it.",
          "title": "Stop rewards in this currency"
        },
        "updateLimit": {
          "description": "Change the most Frak can pay out as rewards from your budget.",
          "title": "Change spending limit"
        },
        "withdraw": {
          "description": "Send funds from your budget to your Frak wallet.",
          "title": "Withdraw funds"
        }
      }
    },
    "internal": {
      "bank": {
        "address": "Address",
        "checkedAt": "Read on-chain",
        "closed": "Closed",
        "closedHint": "The bank is closed: nothing is paid until it reopens.",
        "description": "Pays Frak's signup rewards and game prizes. Every brand opted into the shared bank draws on the same balance.",
        "merchants": {
          "empty": "Nothing owed",
          "merchant": "Merchant",
          "title": "What it owes",
          "token": "Token"
        },
        "open": "Open",
        "owed": {
          "depleted": "Waiting for funds",
          "due": "To pay now",
          "later": "Held or locked",
          "processing": "Being sent"
        },
        "owedValue": "{{amount}} ({{count}})",
        "prizes": {
          "confirmedAt": "Confirmed",
          "empty": "No prize confirmed yet",
          "ended": "ended {{date}}",
          "payout": "Payout",
          "prize": "Prize",
          "title": "Game prizes"
        },
        "recheck": {
          "hint": "Settlement re-checks a refilled bank every 3 hours. After a top-up, re-check now to pay what it can cover right away.",
          "result_one": "{{count}} reward back in the queue; settlement started.",
          "result_other": "{{count}} rewards back in the queue; settlement started.",
          "result_zero": "Nothing was waiting on funds; settlement started for the queued rewards.",
          "trigger": "Re-check now"
        },
        "shortfall": "Short by {{amount}}: top up the bank or raise its allowance. Until then these rewards show as \"Waiting for brand funding\".",
        "title": "Frak bank",
        "token": {
          "allowance": "Allowance",
          "balance": "Balance",
          "covered": "Covered",
          "payable": "Can pay now",
          "short": "Short {{amount}}"
        }
      },
      "cashback": {
        "description": "What buyers received for their purchases, per brand: the Frak welcome bonus and the referee share of campaigns.",
        "stats": {
          "distributed": "Total distributed",
          "pending": "Pending",
          "pendingHint": "Held, processing or waiting for funds. Cancelled and expired excluded.",
          "welcomeBonuses": "Welcome bonuses"
        },
        "table": {
          "brand": "Brand",
          "empty": "No cashback paid yet",
          "kindValue": "{{rewards}} · {{amount}}",
          "lastReward": "Last reward",
          "pending": "Pending",
          "referee": "Referee cashback",
          "title": "By brand",
          "total": "Total",
          "users": "Buyers",
          "welcomeBonus": "Welcome bonus"
        },
        "title": "Cashback paid to buyers"
      },
      "draw": {
        "algorithm": "Algorithm",
        "beacon": "Beacon",
        "beaconSigned": "Recorded",
        "beaconWaiting": "Waiting",
        "candidate": {
          "accountCreated": "Account created",
          "adminOnlyHint": "This draw predates the 24 h window: only you can pass the turn on.",
          "awaitingAdmin": "Ready for review",
          "awaitingPlayer": "Waiting for the player",
          "checkedAt": "Follow checked",
          "follows": "Follows @frak_fr",
          "metaDown": "Meta did not answer: the follow shown is the last one we read.",
          "notToldYet": "Not told yet",
          "pid": "Public id",
          "player": "Player",
          "tickets": "Tickets in the draw",
          "title": "Candidate #{{rank}}",
          "verifyBy": "Deadline",
          "windowHint": "A candidate who is not certified and following has 24 h from their push; then the turn passes to the next one."
        },
        "candidates": "Candidates",
        "candidatesValue": "{{rejected}} rejected of {{total}}",
        "check": {
          "algorithm_known": "The algorithm is known",
          "beacon_signed": "drand signed this round",
          "candidates_replay": "The candidates replay in the same order",
          "quicknet_beacon": "The beacon is drand quicknet's",
          "randomness_matches": "The randomness comes from the signature",
          "rejections_in_order": "Each rejection passed over the next candidate in order",
          "root_matches": "The snapshot root hashes the published list",
          "round_after_freeze": "The round came out after the freeze",
          "total_matches": "The ticket total adds up",
          "winner_first_unrejected": "The winner is the first candidate not rejected"
        },
        "confirm": {
          "confirm": "Pay the prize",
          "description": "Their follow is re-read from Meta, then the prize is paid from the shared bank. This cannot be undone.",
          "title": "Pay this winner?",
          "trigger": "Confirm and pay"
        },
        "discarded": {
          "not_following": "Not following",
          "not_linked": "No Instagram"
        },
        "freeze": {
          "confirm": "Freeze",
          "description": "Every player's tickets are counted once and published with a future drand round. This cannot be undone.",
          "title": "Freeze this game's tickets?",
          "trigger": "Freeze now"
        },
        "frozenAt": "Frozen",
        "notFrozen": "Not frozen yet. The cron freezes a game about an hour after it ends, and gives up 7 days later.",
        "participants": "Players",
        "participantsValue": "{{eligible}} eligible of {{total}}",
        "reason": {
          "fraud": "Fraud",
          "ineligible": "Ineligible",
          "not_following_at_review": "Not following at review",
          "not_verified_in_time": "Not verified in time",
          "unreachable": "Unreachable"
        },
        "reject": {
          "confirm": "Reject",
          "description": "Reason: {{reason}}. The next candidate is up; rejecting the last one leaves the draw without a winner.",
          "reason": "Rejection reason",
          "title": "Reject this candidate?",
          "trigger": "Reject"
        },
        "rejection": "#{{rank}}: {{reason}}, by {{actor}} on {{date}}",
        "rejections": "Rejections",
        "root": "Snapshot root",
        "round": "drand round",
        "status": {
          "confirmed": "Winner confirmed",
          "drawn": "Under review",
          "frozen": "Frozen",
          "void": "No winner"
        },
        "tickets": "Tickets in the draw",
        "title": "Draw",
        "verify": {
          "allGood": "The draw replays from its public record.",
          "failed": "The public record does not replay: look at the failing checks.",
          "publicRecord": "Public record",
          "run": "Replay the draw",
          "title": "Verification"
        },
        "winner": {
          "confirmedBy": "confirmed by {{actor}} on {{date}}",
          "depleted": "The bank cannot cover it yet, so the winner sees \"Waiting for brand funding\".",
          "openBank": "Open the bank",
          "payout": "Payout",
          "title": "Winner"
        }
      },
      "errors": {
        "generic": "Something went wrong, try again."
      },
      "form": {
        "budget": "Budget (EURe)",
        "stepUpHint": "You will be asked to confirm with your second factor.",
        "timeZone": "Times in {{timeZone}}",
        "unlockDays": "Days to unlock a reward"
      },
      "game": {
        "announce": {
          "confirm": "Send",
          "description": "Every wallet with notifications on gets \"A new Frak Game is live!\" with the prize, pointing to the @frak_fr Instagram story. Post the story with the code first: this push can only be sent once.",
          "sentAt": "Push sent on {{date}}",
          "sentTo_one": "Push sent to {{count}} wallet",
          "sentTo_other": "Push sent to {{count}} wallets",
          "title": "Send the new game push to everyone?",
          "trigger": "Notify everyone"
        },
        "back": "All games",
        "create": {
          "code": "Vanity code (optional)",
          "codePlaceholder": "6 characters, random if empty",
          "endsAt": "Ends",
          "noSponsor": "No sponsor",
          "prizeAmount": "Prize (EUR)",
          "prizeDescription": "Prize description",
          "reward": "Join reward (EURe)",
          "rewardHint": "Paid once to each new user who joins.",
          "sponsor": "Sponsor",
          "startsAt": "Starts",
          "submit": "Open the game",
          "title": "Open a game"
        },
        "detail": {
          "days_one": "{{count}} day",
          "days_other": "{{count}} days",
          "ended": "Ended",
          "endsIn": "Ends in {{time}}",
          "hours_one": "{{count}} hour",
          "hours_other": "{{count}} hours",
          "prize": "Prize {{amount}}",
          "showQr": "Show QR",
          "sponsor": "sponsored by {{name}}",
          "startsIn": "Starts in {{time}}",
          "window": "{{start}} → {{end}}"
        },
        "list": {
          "budget": "Join rewards",
          "code": "Code",
          "create": "New game",
          "draw": "Draw",
          "empty": "No game yet",
          "phase": "Status",
          "players": "Players",
          "prize": "Prize",
          "runDraws": "Run the draw pass",
          "runDrawsResult": "Frozen {{frozen}}, drawn {{drawn}}, candidate windows moved {{advanced}}.",
          "title": "Games",
          "window": "Window"
        },
        "notFound": "This game does not exist.",
        "pause": "Pause",
        "phase": {
          "ended": "Ended",
          "live": "Live",
          "paused": "Paused",
          "upcoming": "Upcoming"
        },
        "players": {
          "counts": "Counts",
          "draw": "Draw",
          "empty": "Nobody joined yet",
          "frozen": "As frozen for the draw",
          "instagram": "Instagram",
          "joinedAt": "Joined",
          "live": "Live, counted at {{time}}, refreshed every {{seconds}} s",
          "player": "Player",
          "search": "Wallet, Instagram or id",
          "tickets": "Tickets",
          "title_one": "{{count}} player",
          "title_other": "{{count}} players",
          "wouldNotCount": "Would not count"
        },
        "qr": {
          "download": "Download the QR (SVG)",
          "link": "Link behind the QR"
        },
        "resume": "Resume",
        "stats": {
          "budget": "Join rewards paid",
          "budgetOf": "of {{total}}",
          "bySource": "Tickets by source",
          "declared_one": "{{count}} declared handle",
          "declared_other": "{{count}} declared handles",
          "eligibleFrozen_one": "{{count}} counted in the draw",
          "eligibleFrozen_other": "{{count}} counted in the draw",
          "eligibleLive_one": "{{count}} would count in the draw now",
          "eligibleLive_other": "{{count}} would count in the draw now",
          "instagram": "Certified followers",
          "players": "Players",
          "tickets": "Tickets",
          "ticketsInDraw_one": "{{count}} in the draw",
          "ticketsInDraw_other": "{{count}} in the draw"
        }
      },
      "instagram": {
        "certified": "Certified",
        "declared": "Declared",
        "follows": "Follows",
        "none": "No Instagram",
        "notFollowing": "Not following",
        "unknown": "Unknown"
      },
      "lookup": {
        "assets": {
          "amount": "Amount",
          "recipient": "As",
          "status": "Status",
          "title": "Rewards",
          "tx": "Transaction"
        },
        "cancelled": "Cancelled",
        "date": "Date",
        "description": "Everything we know about one person: identity, referrals, interactions and rewards.",
        "groupCreated": "Created {{date}}",
        "identity": "Identity",
        "interactions": "Interactions",
        "latest": "latest {{shown}} of {{total}}",
        "links": {
          "active": "Active",
          "crossMerchant": "Every merchant",
          "referee": "Referee",
          "referrer": "Referrer",
          "removed": "Removed",
          "source": "Source",
          "state": "State"
        },
        "merchant": "Merchant",
        "merged_one": "{{count}} merged group",
        "merged_other": "{{count}} merged groups",
        "none": "Nothing",
        "payload": "Payload",
        "placeholder": "Wallet address, email or identity group id",
        "referees": "Referred",
        "referrers": "Referred by",
        "submit": "Search",
        "type": "Type"
      },
      "payout": {
        "missing": "No payout found",
        "status": {
          "bank_depleted": "Waiting for funds",
          "cancelled": "Cancelled",
          "expired": "Expired",
          "pending": "Queued",
          "processing": "Sending",
          "settled": "Claimable"
        }
      },
      "promotions": {
        "actions": {
          "disable": "Disable",
          "edit": "Edit",
          "enable": "Enable"
        },
        "disable": {
          "confirm": "Disable the promotion",
          "description": "The promotion stops boosting rewards right away. You can enable it again while it has not ended.",
          "title": "Disable {{code}}?"
        },
        "form": {
          "brandSearch": "Search a brand",
          "brandsEmpty": "No brand matches",
          "brandsSelected_one": "{{count}} brand selected",
          "brandsSelected_other": "{{count}} brands selected",
          "code": "Code",
          "codeHint": "Capital letters, digits, _ or -. Clients use it to identify the promotion and it cannot change.",
          "create": "Create the promotion",
          "createTitle": "New promotion",
          "editTitle": "Edit {{code}}",
          "endsAt": "Ends at",
          "explorer": "Explorer",
          "multiplier": "Multiplier",
          "multiplierHint": "2 doubles the rewards. From 1.01 up to 10.",
          "name": "Name",
          "recipients": "Boosted rewards",
          "save": "Save",
          "scope": "Brands",
          "startsAt": "Starts at"
        },
        "issue": {
          "brands": "Pick at least one brand, or boost all explorer brands.",
          "budget": "The budget must be above 0 and at most 1,000,000,000.",
          "budgetBelowSpent": "The budget cannot go below what the promotion already used.",
          "code": "The code needs 3 to 32 capital letters, digits, _ or -, starting with a letter or a digit.",
          "ended": "The end is already in the past.",
          "multiplier": "The multiplier must be between 1.01 and 10.",
          "name": "Give the promotion a name of up to 80 characters.",
          "recipients": "Pick at least one reward to boost.",
          "window": "The end must come after the start."
        },
        "list": {
          "create": "New promotion",
          "description": "Multiply brand rewards over a period. The Frak bank pays the extra.",
          "empty": "No promotion yet"
        },
        "recipient": {
          "referee": "Referee",
          "referrer": "Referrer",
          "welcome_bonus": "Welcome bonus"
        },
        "scope": {
          "all": "All explorer brands",
          "selected": "Selected brands"
        },
        "status": {
          "disabled": "Disabled",
          "ended": "Ended",
          "exhausted": "Budget used up",
          "live": "Live",
          "scheduled": "Scheduled"
        },
        "table": {
          "budget": "Budget",
          "moreBrands_one": "+{{count}} more",
          "moreBrands_other": "+{{count}} more",
          "multiplier": "Multiplier",
          "period": "Period",
          "promotion": "Promotion",
          "scope": "Brands",
          "spendValue_one": "{{owed}} owed · {{paid}} paid · {{rewards}} reward",
          "spendValue_other": "{{owed}} owed · {{paid}} paid · {{rewards}} rewards"
        }
      },
      "refresh": "Refresh",
      "rule": {
        "budget": "Budget used",
        "budgetValue": "{{used}} used of {{total}}",
        "recipient": {
          "referee": "Friend",
          "referrer": "Referrer"
        },
        "reward": "{{recipient}} {{amount}}",
        "status": {
          "active": "Live",
          "archived": "Archived",
          "draft": "Draft",
          "paused": "Paused"
        },
        "unlimited": "no limit"
      },
      "sdkActivity": {
        "actions": {
          "hide": "Hide",
          "show": "Show"
        },
        "description": "Brands that stopped running the Frak SDK come first. Frak is alerted on Slack when a live brand has been silent for {{days}} days.",
        "empty": "No brand to watch yet",
        "explorer": {
          "hidden": "Hidden by Frak",
          "listed": "Listed",
          "notListed": "Not listed",
          "off": "Off"
        },
        "hide": {
          "confirm": "Hide the brand",
          "description": "Frak hides the brand from the public explorer until it's shown again. Its own listing setting is kept.",
          "title": "Hide {{name}} from the explorer?"
        },
        "never": "Never seen",
        "noActiveCampaign": "No active campaign",
        "pageCheck": {
          "found": "SDK on the homepage",
          "missing": "SDK not on the homepage",
          "unreachable": "Homepage unreachable"
        },
        "status": {
          "active": "Active",
          "pending": "Waiting",
          "silent": "Silent"
        },
        "table": {
          "alerted": "Alerted",
          "explorer": "Explorer",
          "lastSeen": "Last seen",
          "merchant": "Brand",
          "pageCheck": "Homepage",
          "status": "Status"
        },
        "watchingSince": "Watched since {{date}}"
      },
      "setup": {
        "merchant": {
          "bank": "Bank",
          "description": "Pays the game rewards and prizes from the shared campaign bank. Seed it once per environment.",
          "domain": "Domain",
          "owner": "Owner",
          "ownerHint": "Wallet address or business account id. Defaults to you.",
          "submit": "Seed the Frak merchant",
          "title": "Frak merchant"
        },
        "missing": "Missing",
        "ready": "Ready",
        "signupRule": {
          "description": "Paid to both sides when a friend signs up with a user's code.",
          "needsMerchant": "Seed the Frak merchant first.",
          "pauseHint": "Pause it from the Frak merchant's campaigns to publish a new one.",
          "referee": "Friend (EURe)",
          "referrer": "Referrer (EURe)",
          "submit": "Publish the signup reward",
          "title": "Signup reward"
        }
      },
      "setupCode": {
        "description": "Lets a merchant register a domain without the DNS record. It only works for this domain and this owner.",
        "domain": "Merchant domain",
        "owner": "Owner",
        "ownerHint": "Their wallet address, or their email when they log in without a wallet.",
        "result": "Setup code for {{domain}}",
        "submit": "Generate",
        "title": "Merchant setup code"
      },
      "tickets": {
        "brandShare": "brand share",
        "instagramCertified": "Instagram",
        "join": "join",
        "purchase": "purchase",
        "referredPurchase": "friend's purchase",
        "referredSignup": "friend's signup"
      }
    },
    "members": {
      "audience": {
        "minMember": "No member matches. Widen the dates or the number of interactions.",
        "reach": "You will reach {{count}} members",
        "required": "Select a filter below to choose who receives this notification.",
        "title": "Audience"
      },
      "columns": {
        "interactions": "Interactions",
        "memberFrom": "Member since",
        "merchants": "Store",
        "rewards": "Rewards earned ({{currency}})",
        "wallet": "Customer"
      },
      "empty": {
        "filtered": "No member matches these filters. Change the dates or the number of interactions.",
        "none": "No member yet. Customers appear here after their first interaction with your store."
      },
      "filters": {
        "button": "Filters",
        "from": "From",
        "interactions": "Interactions",
        "max": "Max",
        "maxGreaterThanMinError": "Max must be higher than min.",
        "maxInteractions": "No maximum",
        "maxInteractionsError": "Maximum interactions can't be negative",
        "membershipDate": "Member since",
        "min": "Min",
        "minInteractions": "0",
        "minInteractionsError": "Minimum interactions can't be negative",
        "pickDate": "Pick a date",
        "reset": "Reset filters",
        "segment": "Segment",
        "to": "To"
      },
      "intro": "Members are customers who interacted with your store through Frak. An interaction is a tracked action, such as sharing a link, arriving through a link or placing an order.",
      "platformAdminNotice": "Member data is hidden in read-only mode.",
      "resources": {
        "list": "your members"
      },
      "sendPushNotification": "Send push notification",
      "tabs": {
        "members": "Members",
        "push": "Push notifications"
      }
    },
    "merchant": {
      "affiliate": {
        "brandId": "TakeAds ID",
        "description": "This store earns through its TakeAds affiliate connection.",
        "title": "Affiliate configuration",
        "trackingLink": "Tracking link"
      },
      "affiliateTag": "TakeAds",
      "create": {
        "actions": {
          "back": "Back",
          "close": "Close",
          "completeRegistration": "Register my store",
          "continue": "Continue"
        },
        "currencyInfo": {
          "circleDescription": "Rewards are paid in USDC, a digital dollar. Best if your customers already use cryptocurrencies.",
          "circleName": "USDC (Circle):",
          "moneriumDescription": "Rewards are paid in euros. Customers can send them to their bank account (IBAN).",
          "moneriumName": "EUR (Monerium):"
        },
        "dns": {
          "copy": "Copy",
          "helpBody": "The steps depend on who manages your domain (for example Cloudflare, GoDaddy or Namecheap). Our guide explains them one by one.",
          "helpCta": "Open the guide",
          "helpQuestion": "How do I add this record?",
          "helper": "Where you manage your domain, add a TXT record with this value. It can take time to appear. Then click “Continue”.",
          "title": "Prove this domain is yours",
          "verifiedViaShopify": "Domain verified through your Shopify account. Nothing to add."
        },
        "fields": {
          "currency": {
            "description": "The default currency for your campaign rewards. You can change it later.",
            "label": "Reward currency"
          },
          "domain": {
            "alreadyRegistered": "{{domain}} is already registered. If it should be yours, contact hello@frak-labs.com.",
            "dnsNotSet": "We cannot find the TXT record yet, or the setup code is not valid. Changes to a domain can take time to appear. Check the value and the code, wait a little, then click “Continue” again.",
            "hint": "The address your customers use, like myshop.com. No https://.",
            "invalid": "Enter a domain like myshop.com",
            "label": "Your store's domain",
            "nameLabel": "Domain",
            "placeholder": "myshop.com",
            "required": "Enter your store's domain",
            "verifyFailed": "We could not check your domain. Try again in a moment."
          },
          "name": {
            "label": "Store name",
            "minLength": "The store name must have at least 2 characters",
            "placeholder": "Store name",
            "required": "Enter your store name"
          },
          "setupCode": {
            "emailUnverified": "Your setup code is tied to your e-mail, which is not confirmed yet. Confirm it in Settings, under “How you log in”, then click “Continue” again.",
            "label": "Setup code (only if Frak gave you one)",
            "placeholder": "Setup code"
          }
        },
        "instructions": {
          "approve": "Confirm in your Frak wallet. No money moves.",
          "duration": "This usually takes less than a minute.",
          "onChain": "Your store is saved on the blockchain, a public record."
        },
        "platformAdmin": {
          "description": "Advanced options for the Frak team.",
          "label": "Frak admin options",
          "skipDomain": {
            "description": "Register without the domain ownership check. The confirmation is still required.",
            "title": "Skip domain verification"
          },
          "takeadsMerchantId": {
            "label": "TakeAds ID",
            "mustBeInteger": "Enter a positive whole number",
            "placeholder": "e.g. 12345"
          },
          "takeadsTrackingLink": {
            "invalidUrl": "Enter a valid URL",
            "label": "TakeAds tracking link",
            "placeholder": "https://tatrck.com/h/..."
          },
          "useFrakBank": {
            "description": "Link this store to the shared Frak reward budget instead of creating a dedicated one.",
            "title": "Use the shared Frak reward budget"
          }
        },
        "progress": {
          "confirm": "Confirm in your Frak wallet",
          "done": "Your store is registered",
          "failed": "We could not register your store. Try again. If it keeps failing, email hello@frak-labs.com.",
          "registering": "Saving your store..."
        },
        "registration": {
          "description": "When you register your store:",
          "label": "What happens next"
        },
        "steps": {
          "details": {
            "hint": "Name, currency and domain",
            "label": "Your store",
            "subtitle": "Tell us about your store.",
            "title": "Add a store"
          },
          "registration": {
            "hint": "Check and confirm",
            "label": "Confirmation",
            "subtitle": "Frak saves your store on the blockchain, a public record.",
            "title": "Confirm your store"
          }
        },
        "summary": {
          "currency": "Currency",
          "description": "Check these details, then confirm.",
          "domain": "Domain",
          "label": "Summary",
          "name": "Store name",
          "provider": "Payment partner"
        }
      },
      "setupStatus": {
        "completeStep": "Complete this step",
        "documentation": "Read the guide",
        "steps": {
          "addCampaign": {
            "description": "Reward the ambassadors who share your store.",
            "name": "Launch a campaign"
          },
          "addFunding": {
            "description": "Rewards are paid from this budget.",
            "name": "Add funds to your budget"
          },
          "otherAdmin": {
            "description": "If you are away, someone else can still manage your store.",
            "name": "Add another admin (recommended)"
          },
          "runningBank": {
            "description": "Rewards are paid only when “Pay rewards” is on in “Manage budget”. This needs a linked Frak wallet.",
            "name": "Turn on “Pay rewards”"
          }
        },
        "success": "Your store is ready.",
        "title": "Setup checklist",
        "warningLine1": "Some steps are not done yet.",
        "warningLine2": "Finish them to complete your setup."
      }
    },
    "merchantEdit": {
      "close": "Close",
      "details": {
        "currency": "Reward currency",
        "domain": "Domain",
        "edit": "Edit",
        "name": "Store name",
        "title": "Your store"
      },
      "discard": {
        "confirm": "Discard changes",
        "description": "You have unsaved changes. Discard them?",
        "keepEditing": "Keep editing",
        "title": "Discard changes?"
      },
      "domains": {
        "add": "Add domain",
        "addError": "We could not add the domain. Try again.",
        "additionalLabel": "Extra domain",
        "claimed": "This domain is already registered to another store. Contact <support>hello@frak-labs.com</support> to sort it out.",
        "description": "Other addresses where your store runs, like your .myshopify.com address. Frak recognizes your store on these addresses and on your main domain.",
        "empty": "No extra domains yet.",
        "invalid": "Enter a domain like myshop.com",
        "manage": "Manage domains",
        "more": "+{{count}} more",
        "placeholder": "e.g. mystore.myshopify.com",
        "remove": "Remove",
        "title": "Extra domains"
      },
      "editMerchant": {
        "cancel": "Cancel",
        "currency": "Reward currency",
        "description": "Update your store name and reward currency.",
        "domain": "Domain",
        "infoCircle": "USDC (Circle):",
        "infoMonerium": "EUR (Monerium):",
        "name": "Store name",
        "namePlaceholder": "Store name",
        "nameRequired": "Enter your store name",
        "save": "Save changes",
        "title": "Edit your store"
      },
      "explorer": {
        "addImage": "Add image",
        "additionalHero": "More cover images",
        "additionalHeroHint": "Up to 4 more, shown one after the other.",
        "browseFiles": "Choose a file",
        "crop": {
          "cancel": "Cancel",
          "confirm": "Crop and upload",
          "description": "This image is outside the accepted ratio ({{min}} to {{max}}). Drag and zoom to choose the part to keep.",
          "descriptionFits": "Drag and zoom to frame your image, or use it as is.",
          "failed": "Could not crop this image. Try another file.",
          "ratio": "Ratio",
          "title": "Crop your image",
          "useAsIs": "Use as is",
          "zoom": "Zoom"
        },
        "currentImage": "Current image",
        "description": "Description",
        "descriptionPlaceholder": "Describe your store in a few lines",
        "doneEditing": "Done",
        "dragAndDrop": "Drag and drop an image here",
        "dropHere": "Drop image here",
        "editImage": "Edit",
        "errors": {
          "duplicateImage": "You already uploaded this image. Pick it from your existing images, or upload a different one.",
          "fileRejected": "This file does not meet the requirements above. Choose another image.",
          "invalidMimeType": "This file type is not accepted. Use a PNG, JPEG, WebP, SVG or GIF image.",
          "unsafeSvg": "We can't use this SVG. Export it as a plain SVG, without embedded fonts or links, or upload a PNG instead.",
          "uploadFailed": "The upload failed. Try again."
        },
        "heroHint": "The main image at the top of your app listing.",
        "heroImage": "Cover image",
        "hiddenByFrak": "Frak has hidden your store from the Frak app. Your settings are kept and apply again once Frak shows it. <support>Contact us</support>.",
        "imageUnavailable": "This image could not be displayed",
        "intro": "Your app listing is your store's page in the Frak app, where customers can discover your store.",
        "invalidUrl": "Enter a valid image URL (https://…)",
        "listed": "Show my store in the Frak app",
        "logo": "Logo",
        "or": "or",
        "previewDisabledHint": "Turn on \"Show my store in the Frak app\" to go live.",
        "readOnly": {
          "hidden": "Hidden by Frak",
          "listed": "Shown",
          "notListed": "Not shown"
        },
        "removeImage": "Remove image",
        "removeSlide": "Remove image {{index}}",
        "restrictions": {
          "hero": "Formats: PNG, JPEG, WebP, SVG, GIF. At least 800×450 px. Width to height ratio between 4:3 and 2:1. 10 MB maximum.",
          "icon": "Formats: PNG, JPEG, WebP, SVG, GIF. At least 64×64 px. Width to height ratio between 1:2 and 2:1. 10 MB maximum.",
          "logo": "Formats: PNG, JPEG, WebP, SVG, GIF. At least 128×128 px. Width to height ratio between 1:2 and 2:1. 10 MB maximum."
        },
        "slide": "Slide {{index}}",
        "title": "App listing",
        "uploaded": "Image uploaded",
        "uploading": "Uploading...",
        "useExisting": "Use an existing image:"
      },
      "merchantId": {
        "copy": "Copy the merchant ID",
        "description": "Identifies your store at Frak. Adding it to the Frak snippet on your site lets the share button show its reward sooner on a visitor's first page.",
        "title": "Merchant ID"
      },
      "newsletter": {
        "description": "Add this link to your newsletter or any marketing e-mail. It opens your store with the Frak sharing window, showing your current campaign rewards, so customers can share and earn right away.",
        "title": "Newsletter sharing link"
      },
      "packageIds": {
        "add": "Add app",
        "addError": "We could not add the app. Try again.",
        "additionalLabel": "App ID",
        "claimed": "This app is already registered to another store. Contact <support>hello@frak-labs.com</support> to sort it out.",
        "description": "Mobile apps that can use your Frak setup. Your app developer gives you the ID.",
        "empty": "No mobile apps yet.",
        "invalid": "Enter an ID like com.mycompany.myapp",
        "manage": "Manage apps",
        "placeholder": {
          "android": "e.g. com.example.myapp",
          "ios": "e.g. 57DZ6Z2235.com.example.MyApp"
        },
        "platform": {
          "android": "Android",
          "ios": "iOS"
        },
        "platformLabel": "System",
        "remove": "Remove",
        "title": "Mobile apps"
      },
      "purchaseTracker": {
        "description": "Frak needs to know about your orders to pay rewards. A webhook is a message your shop sends to Frak when an order changes. Connect your shop here.",
        "loadFailed": "We could not load the order tracking status. Refresh the page in a few seconds.",
        "notRegistered": "Not connected",
        "platform": "Shop software",
        "registered": "Connected",
        "sheet": {
          "change": {
            "confirm": "Change",
            "description": "Order tracking can stop until the new connection is saved.",
            "internalWarning": "You cannot go back from this dashboard. To reconnect, set up the connection again from the Frak app for Shopify or the Frak plugin for WordPress.",
            "title": "Change shop software?"
          },
          "description": "Choose your shop software, then follow the steps. Frak then receives your orders.",
          "instructions": {
            "custom": "For a shop built by a developer. Give this page to your developer, who can follow the <doc>documentation</doc>.",
            "internal1": "Your orders already reach Frak. This usually means you use the Frak app for Shopify or the Frak plugin for WordPress. Nothing to do.",
            "internal2": "If this looks wrong, choose your shop software above to set up the connection yourself.",
            "magento": "To connect Adobe Commerce (Magento 2), ask your developer to install the <doc>frak-labs/magento2-module</doc> package. Then open <italic>Stores > Configuration > Frak > Webhook Secret</italic> in your Magento admin and paste the secret below.",
            "shopify": "In your Shopify admin, open <italic>Settings > Notifications > Webhook</italic>. Create a webhook for the <italic>Order Updated</italic> event and paste the URL below. Shopify then shows a signing key at the bottom of the webhooks list. Paste that key in the field below, then click “Connect”.",
            "woocommerce": "In your WordPress admin, open <italic>WooCommerce > Settings > Advanced > Webhooks</italic>. Create a webhook with the topic <italic>Order Updated</italic>. Paste the URL and the secret below, then click “Connect”."
          },
          "platformTitle": "Shop software",
          "platforms": {
            "custom": "Other",
            "internal": "Frak app or plugin",
            "magento": "Magento",
            "shopify": "Shopify",
            "woocommerce": "WooCommerce"
          },
          "register": "Connect",
          "registerHint": "Once the URL and secret are in your shop, click “Connect”. Keep this panel open until then.",
          "secretLabel": "Secret",
          "shopify": {
            "keyLabel": "Signing key",
            "keyPlaceholder": "Copy the signing key shown at the bottom of the webhooks list in your Shopify admin",
            "missingKey": "Paste the signing key from Shopify"
          },
          "stats": {
            "firstPurchase": "First order",
            "lastPurchase": "Last order",
            "lastUpdate": "Last update",
            "none": "None yet",
            "title": "Figures"
          },
          "update": "Save changes",
          "urlLabel": "URL"
        },
        "status": "Status",
        "title": "Order tracking",
        "tracked": "Orders tracked",
        "update": "Edit connection"
      },
      "saveAll": "Save all changes",
      "saveError": "Some changes could not be saved. Check the fields and try again.",
      "subscriptionRejected": "Your Recharge connection is not working, so subscription renewals are not counted and their rewards are not paid. Reconnect your Recharge token in the “Connections” tab: orders from the last 7 days will be counted once it works again.",
      "subscriptions": {
        "actions": {
          "connect": "Connect",
          "disconnect": "Disconnect",
          "reconnect": "Reconnect",
          "replace": "Replace token"
        },
        "banner": {
          "cta": "Reconnect Recharge",
          "message": "Your Recharge connection is not working, so subscription renewals are not counted. Orders from the last 7 days will be counted once your token works again.",
          "messageWithOrders_one": "Your Recharge connection is not working, so subscription renewals are not counted. {{count}} order from the last 7 days will be counted once your token works again.",
          "messageWithOrders_other": "Your Recharge connection is not working, so subscription renewals are not counted. {{count}} orders from the last 7 days will be counted once your token works again."
        },
        "connected": "Connected",
        "description": "Connect Recharge so Frak can recognize subscription orders and reward subscribers as they keep paying. This is optional.",
        "disconnectDialog": {
          "description": "Frak will stop recognizing subscription orders, so renewals no longer count toward rewards. If you reconnect within 7 days, the orders received in between are still counted.",
          "title": "Disconnect Recharge?"
        },
        "disconnectedNotice": "Disconnected on {{disconnectedOn}}: reconnect before {{deadline}} to count the orders received in the meantime.",
        "errors": {
          "disconnect": "We could not disconnect Recharge. Try again.",
          "failed": "We could not connect Recharge. Try again.",
          "invalidToken": "Recharge rejected this token. Check that it is correct and has the read_orders and read_subscriptions scopes.",
          "unavailable": "Recharge could not be reached. Try again in a few seconds.",
          "webhookMissing": "Set up order tracking for your Shopify store first, then connect Recharge again."
        },
        "loadFailed": "We could not load the subscription status. Refresh the page in a few seconds.",
        "needsWebhook": "Set up order tracking above first, then come back to connect Recharge.",
        "notConnected": "Not connected",
        "pendingOrders": "Orders waiting",
        "rejected": "Token rejected",
        "rejectedOn": "Rejected on",
        "status": "Status",
        "title": "Subscriptions (Recharge)",
        "tokenHint": "Create it in Recharge under “Tools & apps” > “API tokens”, with the read_orders and read_subscriptions scopes. Frak stores it encrypted and never shows it again.",
        "tokenLabel": "Recharge API token",
        "unsupportedPlatform": "Subscriptions can only be connected on Shopify stores for now."
      },
      "tabs": {
        "affiliate": "Affiliation",
        "explorer": "App listing",
        "identity": "Appearance",
        "integration": "Connections",
        "team": "Team"
      },
      "team": {
        "add": {
          "addedSuccess": "{{email}} was added to the team",
          "description": "Add an admin by e-mail or by Frak wallet address. If they have no Frak account yet, we e-mail them an invitation.",
          "emailInvalid": "Enter a valid e-mail address",
          "emailLabel": "E-mail address",
          "emailPlaceholder": "name@company.com",
          "emailUnverified": "The Frak account using this e-mail hasn't confirmed it yet. Ask its owner to confirm it in Settings, under “How you log in”, then try again.",
          "error": "We could not add the admin. Try again.",
          "invalid": "This is not a wallet address. It starts with 0x.",
          "invitedSuccess": "Invitation sent to {{email}}",
          "label": "Frak wallet address (starts with 0x)",
          "modeEmail": "E-mail",
          "modeWallet": "Frak wallet",
          "placeholder": "0x…",
          "submit": "Add team member",
          "title": "Add a team member"
        },
        "addMember": "Add a team member",
        "headers": {
          "action": "Action",
          "role": "Role",
          "wallet": "Team member"
        },
        "invited": "Invitation sent",
        "me": "You:",
        "removalsHint": "Removals apply when you save.",
        "removeMember": "Remove team member",
        "resendError": "We could not resend the invitation. Try again.",
        "resendInvite": "Resend invitation",
        "resendSuccess": "Invitation resent to {{email}}",
        "roles": {
          "admin": "Admin",
          "owner": "Owner"
        },
        "rolesHint": "Owners and admins can both manage the store and its team. An owner cannot be removed here.",
        "saveAll": "Save all changes",
        "saveError": "We could not save some changes. Try again.",
        "undoRemove": "Undo removal",
        "walletlessMember": "Member (e-mail only)"
      },
      "title": "Edit your store"
    },
    "onboarding": {
      "actions": {
        "back": "Back",
        "close": "Close tour",
        "done": "Done",
        "fullTour": "Show the full tour",
        "next": "Next",
        "skip": "Skip tour"
      },
      "billing": {
        "info": {
          "body": "Add your company name, VAT number, address and invoice email. They appear on all your invoices. Once saved, your invoices and deposits are listed below this card, in two tabs. Select the download icon to get a PDF.",
          "title": "Invoice information"
        }
      },
      "campaignWizardBasics": {
        "currency": {
          "body": "Ambassadors and referred customers are paid in this currency. Keep your store's default unless this campaign needs another one.",
          "title": "Reward currency"
        },
        "saveDraft": {
          "body": "“Save as draft” keeps your progress without publishing. The campaign then waits in the “Draft” tab of your campaign list.",
          "title": "Finish later"
        },
        "steps": {
          "body": "The list shows which step you are on. Each step is saved when you select “Continue”, so you can leave and come back later.",
          "title": "Step by step"
        },
        "store": {
          "body": "The campaign runs on this store, and its rewards are paid from this store's budget.",
          "title": "Store"
        },
        "title": {
          "body": "Only you see this name. Pick one that helps you find the campaign in your list later, for example the season or the offer.",
          "title": "Campaign title"
        }
      },
      "campaignWizardBudget": {
        "amount": {
          "body": "The “Budget amount” is the most this campaign can spend. Once it is fully paid out, the campaign stops automatically.",
          "title": "Campaign amount"
        },
        "breakdown": {
          "body": "Frak keeps {{percent}}% of the budget as its commission, and the rest pays rewards. The bar shows both amounts as you type.",
          "title": "Where the budget goes"
        },
        "period": {
          "body": "“Whole campaign” sets one total for the whole campaign. “Per day”, “Per week” and “Per month” set a limit that starts again at each new period.",
          "title": "Budget period"
        },
        "plan": {
          "body": "When someone subscribes, the cost of their whole plan is set aside from this budget. Rewards that expire before they are paid go back to the budget.",
          "title": "One plan per new subscriber"
        },
        "schedule": {
          "body": "Start as soon as you publish, or on a date you choose. Add an end date if the campaign must stop on its own.",
          "title": "Schedule"
        }
      },
      "campaignWizardGoals": {
        "goal": {
          "body": "The goal is the action that earns a reward: an order for Sales, a visit for Traffic, a sign-up for Registration, a subscription for Subscriptions. It decides which steps and reward types come next.",
          "title": "Choose a goal"
        },
        "registration": {
          "body": "A sign-up on your store earns a fixed reward. There is no Products step, because a sign-up has no order.",
          "title": "Registration goal"
        },
        "sales": {
          "body": "You will be able to choose which products count, then reward a fixed amount, a % of the order total, or an amount by order range.",
          "title": "Sales goal"
        },
        "subscription": {
          "body": "The “Subscriptions” goal rewards the ambassador and the referred customer as the subscription goes on, not only at the first payment. It needs Recharge connected in the “Connections” tab of your store.",
          "title": "Subscription campaigns"
        },
        "traffic": {
          "body": "A visit through an ambassador's link earns a fixed reward. There is no Products step, because a visit has no order.",
          "title": "Traffic goal"
        }
      },
      "campaignWizardProducts": {
        "exclude": {
          "body": "Choose “is not one of” to leave products out. The reward is then calculated on the other products only, and it cannot be a fixed amount.",
          "title": "Excluding products"
        },
        "predicate": {
          "body": "Choose a product detail, such as its name, SKU or price, then how it must match. Each product in the order is checked on its own.",
          "title": "Which products"
        },
        "scope": {
          "body": "With “All products”, every order earns a reward. With “Selected products”, only orders that contain a matching product do.",
          "title": "Products covered"
        },
        "values": {
          "body": "Type values exactly as in your store: capital letters count. With “is one of”, add one value for each product.",
          "title": "Values to match"
        }
      },
      "campaignWizardReferralChain": {
        "levels": {
          "body": "How many levels earn a reward, up to {{max}}. Leave it empty to use {{levels}}.",
          "title": "Maximum levels"
        },
        "preview": {
          "body": "See what each level gets for one reward. If fewer ambassadors are above, the last one gets what is left.",
          "title": "Preview"
        },
        "share": {
          "body": "The direct ambassador keeps this share of the reward. The ambassador above gets the same share of what is left, and so on. Enter a value from {{min}} to {{max}}.",
          "title": "Share for each level"
        },
        "toggle": {
          "body": "Also reward the ambassadors who brought in your ambassador. It costs you nothing more: the ambassador reward is shared, not increased. This step is optional.",
          "title": "Multi-level referral"
        }
      },
      "campaignWizardReview": {
        "publish": {
          "body": "Publishing does not charge you. You may be asked to confirm with 2-step verification first.",
          "title": "Before you publish"
        },
        "summary": {
          "body": "Each line sums up one step. To change something, go back with the arrow at the top left.",
          "title": "Check your campaign"
        }
      },
      "campaignWizardReward": {
        "addTier": {
          "body": "Each range starts where the previous one ends. An order outside every range earns no reward.",
          "title": "Add a range"
        },
        "basis": {
          "body": "Calculate the reward on the whole order total, or only on the products you chose in the Products step.",
          "title": "Calculated on"
        },
        "cost": {
          "body": "This is the total amount paid: Frak keeps a {{percent}}% commission, and you split the rest between the ambassador and the referred customer.",
          "title": "Cost of a reward"
        },
        "costPercentage": {
          "body": "Each rewarded order costs you this share of its total. Frak keeps {{percent}}% of that cost, and you split the rest between the ambassador and the referred customer.",
          "title": "Cost as a % of the order"
        },
        "costPercentagePlan": {
          "body": "Each reward costs you this share of the payment. Frak keeps {{percent}}% of that cost, and you split the rest between the ambassador and the referred customer.",
          "title": "Cost of a reward (%)"
        },
        "costPurchase": {
          "title": "Cost of acquiring a paying customer"
        },
        "eligibility": {
          "body": "Orders below this total earn no reward. Enter 0 to reward any order.",
          "title": "Minimum order"
        },
        "expiry": {
          "body": "If a subscriber goes this many days without paying, the rewards left in their plan expire and their amount goes back to the budget.",
          "title": "Reward expiry"
        },
        "lockup": {
          "body": "Rewards are paid after this number of days, which protects you against refunds. Enter 0 to pay right after the order.",
          "title": "Payout delay"
        },
        "model": {
          "body": "“Fixed amount” pays the same reward on every order. “% of the order total” follows the order. “Rewards by range” pays more on bigger orders.",
          "bodyFixedOnly": "Your goal rewards an action without an order total, so the reward is a fixed amount. The other types are for the Sales goal.",
          "bodySubscription": "“Fixed amount” pays the same reward each time. “% of the order total” pays a share of each payment, and is not available with “Time subscribed”. “Rewards by range” is not available for subscriptions.",
          "title": "Reward type"
        },
        "periods": {
          "body": "Each period sets what the ambassador and the referred customer get for part of the plan. Select “Add a period” to change the reward along the way. The last period ends the plan.",
          "title": "Plan periods"
        },
        "progression": {
          "body": "The first payment always pays a reward. Choose what unlocks the next ones: “Each renewal”, “Amount paid” or “Time subscribed”.",
          "title": "Reward progression"
        },
        "qualify": {
          "body": "Rewards only go to customers who came through an ambassador's link, and to that ambassador.",
          "title": "Who qualifies"
        },
        "split": {
          "body": "“Rewards paid” is what is left after Frak's commission. Once you enter the cost, set what the ambassador and the referred customer each get: together they must equal it. “Use this split” fills in our suggestion.",
          "title": "Split the reward"
        },
        "splitPercentage": {
          "body": "“Rewards paid” is what is left after Frak's commission. Once you enter the cost, set each person's reward as a % of the order total: together they must equal it. “Use this split” fills in our suggestion."
        },
        "splitPercentagePlan": {
          "body": "“Rewards paid” is what is left after Frak's commission. Once you enter the cost, set each person's reward as a % of each payment: together they must equal it. “Use this split” fills in our suggestion."
        },
        "tiers": {
          "body": "Each range covers order totals from a start amount to an end amount, with its own cost per order and its own rewards. The last range has no end. Frak keeps {{percent}}% of each cost.",
          "title": "Order ranges"
        },
        "unsupported": {
          "body": "The message above explains why these subscription rewards cannot be edited here: they stay as saved. To change them, create a new campaign.",
          "title": "Rewards kept as saved"
        }
      },
      "campaignWizardTerritory": {
        "countries": {
          "body": "Choose the countries your campaign targets. Tick a continent to select all its countries, or open it to pick them one by one. Choose at least one to continue.",
          "title": "Countries"
        },
        "special": {
          "body": "Campaigns about credit, jobs, housing, or social and political issues are not supported yet. Leave every category unticked.",
          "title": "Special categories"
        }
      },
      "campaignsList": {
        "actions": {
          "body": "Hover a row to show its ⋯ menu, which also opens results and settings. “Edit” and “Delete” are for drafts, “Pause” for active campaigns, “Resume” for paused ones, “Archive” for active or paused ones.",
          "title": "Actions on a campaign"
        },
        "bulk": {
          "body": "Select rows to pause, archive or delete several campaigns at once.",
          "title": "Several campaigns at once"
        },
        "create": {
          "body": "Start a new campaign here.",
          "title": "Create campaign"
        },
        "list": {
          "body": "Each row is a campaign. Use the tabs to filter by status: “Active”, “Paused”, “Draft”, “Ended” or “Archived”.",
          "title": "All campaigns"
        }
      },
      "campaignsOverview": {
        "create": {
          "body": "Choose a goal, countries, a budget amount and a reward, then review and publish.",
          "title": "Create campaign"
        },
        "journey": {
          "body": "Follow customers from the share button to the order, on your website or in the Frak app.",
          "title": "Customer journey"
        },
        "overview": {
          "body": "See how your campaigns perform: ambassadors, shares, sales generated and average cost per order.",
          "title": "Campaign overview"
        },
        "top": {
          "body": "The 10 campaigns with the most rewards in the chosen period. Select “View all campaigns” to see them all.",
          "title": "Top campaigns"
        }
      },
      "members": {
        "filters": {
          "body": "Use “Date range” to pick when customers joined, and “Filters” to set a minimum or maximum number of interactions.",
          "title": "Filters"
        },
        "list": {
          "body": "Each row is a customer who interacted with your store through Frak. Columns show Member since, Interactions and Rewards earned.",
          "title": "Members"
        },
        "push": {
          "body": "Open the “Push notifications” tab to see past notifications and send a new one.",
          "title": "Push notifications"
        }
      },
      "pageTour": {
        "button": "Help"
      },
      "progress": "Step {{current}} of {{total}}",
      "push": {
        "history": {
          "body": "Sent and scheduled notifications are listed here with their status. Only a scheduled one can be edited or deleted.",
          "title": "Push notifications"
        },
        "send": {
          "body": "Select “Send push notification” to write a message and choose who receives it.",
          "title": "Send push notification"
        }
      },
      "pushCreate": {
        "audience": {
          "body": "Tick “Member since” or “Interactions” to choose who receives it. The number of matching members is shown.",
          "title": "Choose the audience"
        },
        "content": {
          "body": "Give it an internal name only you see, then a title and a message. The image link and the tap link are optional.",
          "title": "Write the notification"
        },
        "schedule": {
          "body": "Send it now or pick a date and time. “Review and send” shows the audience and time before anything goes out.",
          "title": "Choose when to send"
        }
      },
      "settings": {
        "preferences": {
          "body": "Choose your language and the currency used to show amounts in this dashboard.",
          "title": "Language and currency"
        },
        "security": {
          "body": "Set up 2-step verification and see the devices where you are logged in.",
          "title": "Security"
        }
      },
      "setupStatus": {
        "checklist": {
          "body": "Each step shows a check when it is done and a warning when it is not. Select “Complete this step” to do it.",
          "title": "Setup checklist"
        }
      },
      "storeEdit": {
        "connections": {
          "body": "Order tracking tells Frak about your orders, which it needs to pay rewards. The “Merchant ID” card comes first. If you sell subscriptions with Recharge on Shopify, connect it here too. Domains, mobile apps and the newsletter link are here as well.",
          "title": "Connections"
        },
        "tabs": {
          "body": "Use the tabs to move between “Appearance”, “App listing”, “Connections” and “Team”.",
          "title": "Edit your store"
        },
        "team": {
          "body": "Add admins by e-mail or by Frak wallet address.",
          "title": "Team"
        }
      },
      "storeWizard": {
        "details": {
          "body": "Enter your store name and domain, then choose its currency. If a TXT record is shown, add it to prove the domain is yours, then select “Continue”. On the next screen, check the details and select “Register my store”. You may be asked to confirm in your Frak wallet; no money moves.",
          "title": "Add a store"
        }
      },
      "stores": {
        "add": {
          "body": "Connect another store to Frak. You enter its domain and prove that you own it.",
          "title": "Add a store"
        },
        "budget": {
          "body": "Add funds and check your budget, the money that pays rewards. Turning “Pay rewards” on or off, changing the spending limit and withdrawing need a linked Frak wallet.",
          "title": "Manage budget"
        },
        "edit": {
          "body": "Change your store's appearance, its listing in the Frak app, its order tracking connection and your team.",
          "title": "Edit store"
        },
        "overview": {
          "body": "Each card is one store. You manage its budget and settings from here.",
          "title": "My stores"
        }
      },
      "welcome": {
        "account": {
          "body": "Use this menu to switch store, open “Settings” or log out.",
          "title": "Your account"
        },
        "budget": {
          "body": "Funds you add to your budget pay rewards automatically. To add funds, select “Manage budget”.",
          "title": "Add funds"
        },
        "campaigns": {
          "body": "A campaign lets you choose the reward amount, who is eligible and the dates. Open “Campaigns”, then select “Create campaign”.",
          "title": "Create a campaign"
        },
        "help": {
          "body": "Select “Help” on any page to see what that page does. On pages with a sidebar, it can also show this full tour again.",
          "title": "Need help later?"
        },
        "intro": {
          "body": "Connect your store, manage your budget, then create a campaign. To see this tour again, select “Help”, then “Show the full tour”.",
          "title": "Launch your first campaign"
        },
        "linkWallet": {
          "body": "Pausing rewards, changing the spending limit and withdrawing funds need a linked Frak wallet. Select “Link wallet” in “Manage budget”.",
          "title": "Link your Frak wallet (optional)"
        },
        "members": {
          "body": "The “Members” page lists the customers who interacted with your store through Frak. You can send them a push notification from here.",
          "title": "Members and push notifications"
        },
        "payouts": {
          "body": "Use “Pay rewards” in “Manage budget” to pause or resume rewards.",
          "title": "Pause or resume rewards"
        },
        "stores": {
          "body": "Each connected e-commerce site (a “store”) is listed here. Connect a Shopify store from the Frak app in your Shopify admin, or use “Add a store”.",
          "title": "Your stores"
        }
      }
    },
    "platformAdmin": {
      "readOnlyBanner": "Read-only view. You can't make changes.",
      "readOnlySectionTitle": "Read-only stores",
      "readOnlyTag": "Read-only"
    },
    "push": {
      "create": {
        "audience": {
          "countError": "Couldn't count the members who match this audience.",
          "description": "Choose which members should receive this notification.",
          "matched": "Members who match: <0>{{total}}</0>",
          "title": "Audience"
        },
        "campaign": {
          "hint": "A name for your own reference. Members do not see it.",
          "label": "Internal name",
          "maxLength": "The internal name can't exceed 100 characters",
          "minLength": "The internal name requires at least 5 characters",
          "placeholder": "E.g. Summer offer",
          "required": "Internal name is required"
        },
        "charCount": "{{current}} / {{max}} characters",
        "close": "Close",
        "content": {
          "description": "Write the notification your members will receive.",
          "image": {
            "hint": "Optional. Shown in the notification when the device supports it.",
            "label": "Image link",
            "placeholder": "https://..."
          },
          "launchUrl": {
            "hint": "Optional. The page opened when a member taps the notification. If empty, the Frak app opens.",
            "label": "Link opened on tap",
            "placeholder": "https://..."
          },
          "message": {
            "label": "Notification message",
            "max": "The message can't exceed 500 characters",
            "min": "The message requires at least 10 characters",
            "placeholder": "Enter notification message",
            "required": "Notification message is required"
          },
          "notificationTitle": {
            "label": "Notification title",
            "max": "The notification title can't exceed 40 characters",
            "min": "The notification title requires at least 8 characters",
            "placeholder": "Enter notification title",
            "required": "Notification title is required"
          },
          "title": "Notification content"
        },
        "leave": {
          "confirm": "Leave",
          "continueEditing": "Keep editing",
          "description": "You started writing a notification. If you leave, what you entered is lost.",
          "title": "Leave this page?"
        },
        "preview": {
          "message": "Your notification message will appear here.",
          "now": "now",
          "title": "Your notification title"
        },
        "publish": "Review and send",
        "review": {
          "audience": "Audience",
          "audienceValue": "{{total}} members",
          "audienceValue_one": "{{total}} member",
          "audienceValue_other": "{{total}} members",
          "continueEditing": "Back to editing",
          "delivery": "Delivery",
          "error": "We could not send the notification. Try again. If it keeps failing, email hello@frak-labs.com.",
          "immediately": "Immediately",
          "irreversible": "Once sent, a notification can't be edited or deleted.",
          "schedule": "Schedule",
          "send": "Send",
          "title": "Review notification"
        },
        "schedule": {
          "date": {
            "label": "Select date"
          },
          "description": "Choose when this notification should be sent.",
          "later": {
            "description": "Choose a date and time to send.",
            "label": "Schedule for later"
          },
          "now": {
            "description": "Sent as soon as you confirm.",
            "label": "Send immediately"
          },
          "required": "Pick a date and time to send",
          "time": {
            "label": "Select time"
          },
          "timezone": "Time zone: {{timezone}}",
          "title": "When to send"
        },
        "title": "Send push notification",
        "update": "Review changes"
      },
      "history": {
        "audience": {
          "all": "All members",
          "members": "{{count}} members",
          "members_one": "{{count}} member",
          "members_other": "{{count}} members"
        },
        "columns": {
          "audience": "Audience",
          "notification": "Notification",
          "scheduledFor": "Date",
          "sentOpened": "Opened / sent",
          "status": "Status"
        },
        "delete": {
          "cancel": "Cancel",
          "confirm": "Delete",
          "description": "Delete “{{title}}”? It will not be sent. This can't be undone.",
          "error": "We could not delete the notification. Try again.",
          "title": "Delete notification"
        },
        "empty": {
          "filtered": "No notification matches these filters.",
          "none": "You have not sent any notification yet."
        },
        "filters": {
          "button": "Filters",
          "reset": "Reset filters"
        },
        "rowMenu": {
          "aria": "Actions for {{title}}",
          "delete": "Delete",
          "edit": "Edit"
        },
        "status": {
          "scheduled": "Scheduled",
          "sent": "Sent"
        }
      },
      "resources": {
        "history": "your notification history"
      }
    },
    "settings": {
      "billing": {
        "actions": {
          "add": "Add invoice information",
          "cancel": "Cancel",
          "close": "Close",
          "edit": "Edit",
          "save": "Save information",
          "saveChanges": "Save changes"
        },
        "admin": {
          "breakdown": {
            "frakFee": "Frak fee (20%)",
            "gifted": "Gifted amount",
            "gross": "Gross amount",
            "hint": "Estimate. Final VAT and fee are computed when the deposit is created.",
            "net": "Net amount",
            "title": "Estimated breakdown",
            "vat": "VAT (20%)",
            "vatExempt": "VAT (exempt outside FR)"
          },
          "country": {
            "error": "Could not save the billing country. Try again.",
            "hint": "Drives VAT on the merchant's budget display and deposit notes. The merchant still has to complete their billing information.",
            "label": "Billing country",
            "save": "Save country"
          },
          "deposit": {
            "description": "Records a deposit and computes VAT and the Frak fee automatically.",
            "submit": "Create deposit",
            "title": "Add deposit note",
            "trigger": "Add deposit"
          },
          "errors": {
            "create": "We could not create the document. Try again.",
            "void": "We could not void the document. Try again."
          },
          "fields": {
            "currency": {
              "autoPlaceholder": "Select a linked deposit first",
              "label": "Currency"
            },
            "documentDate": {
              "label": "Document date"
            },
            "giftedAmount": {
              "hint": "Offered top-up added back to the net amount, to correct a deposit that was computed wrongly.",
              "label": "Gifted amount (optional)",
              "placeholder": "e.g. 200"
            },
            "grossAmount": {
              "label": "Gross amount",
              "placeholder": "e.g. 1200"
            },
            "linkedDeposit": {
              "label": "Linked deposit",
              "placeholder": "Select the deposit this withdrawal reverses"
            },
            "note": {
              "label": "Note (optional)",
              "placeholder": "Internal note"
            },
            "paymentPlatform": {
              "label": "Payment platform",
              "none": "None"
            },
            "rawIban": {
              "hint": "Only a masked reference (country code + last digits) is ever stored or sent.",
              "label": "IBAN",
              "placeholder": "Enter the destination IBAN"
            },
            "remainingBankAmount": {
              "label": "Remaining bank amount",
              "placeholder": "e.g. 400"
            },
            "txHash": {
              "label": "Transaction hash (optional)"
            }
          },
          "panel": {
            "description": "Set the billing country and create deposit notes and withdraw bills for this merchant. Visible to platform admins only.",
            "title": "Platform admin: billing"
          },
          "table": {
            "void": "Void",
            "voidAria": "Void {{reference}}"
          },
          "void": {
            "confirm": "Void document",
            "description": "This will void {{reference}}. Voided documents are kept for records but excluded from the store's billing history.",
            "title": "Void this document?"
          },
          "withdraw": {
            "description": "Records a withdrawal against a linked deposit and computes the pro-rata restitution automatically.",
            "submit": "Create withdrawal",
            "title": "Add withdraw bill",
            "trigger": "Add withdrawal"
          }
        },
        "errors": {
          "save": "We could not save your invoice information. Your changes are still here. Try again."
        },
        "fields": {
          "billingEmail": {
            "label": "Invoice email",
            "placeholder": "youremail@company.com"
          },
          "city": {
            "label": "City",
            "placeholder": "Enter city"
          },
          "companyName": {
            "label": "Company name",
            "placeholder": "Enter company name"
          },
          "country": {
            "label": "Country",
            "placeholder": "Select country"
          },
          "postalCode": {
            "label": "Postal code",
            "placeholder": "Enter postal code"
          },
          "streetAddress": {
            "label": "Street address",
            "placeholder": "Enter street address"
          },
          "vatNumber": {
            "label": "VAT number",
            "placeholder": "Enter VAT number"
          }
        },
        "info": {
          "label": "Invoice information",
          "missing": "Invoice information missing",
          "missingHint": "These details are used to generate your invoices.",
          "subtitle": "Used on all your invoices.",
          "title": "Invoice information"
        },
        "segments": {
          "deposit": "Deposits",
          "invoices": "Invoices"
        },
        "sheet": {
          "addTitle": "Add invoice information",
          "description": "These details will be used to generate all invoices and billing documents.",
          "editTitle": "Edit invoice information"
        },
        "summary": {
          "address": "Address",
          "billingEmail": "Invoice email",
          "companyName": "Company name",
          "country": "Country",
          "vatNumber": "VAT number"
        },
        "table": {
          "amount": "Amount",
          "date": "Date",
          "description": "Description",
          "download": "Download PDF",
          "downloadError": "We could not download the PDF. Try again.",
          "pdf": "PDF",
          "type": "Type"
        },
        "tag": {
          "deposit": "Deposit",
          "paid": "Paid",
          "withdraw": "Withdrawal"
        },
        "validation": {
          "decimal": "Enter a valid decimal amount",
          "email": "Enter a valid email address",
          "required": "This field is required",
          "txHash": "Enter a valid transaction hash (0x…)"
        }
      },
      "currency": {
        "label": "Currency used to display amounts in this dashboard.",
        "options": {
          "eur": "EUR",
          "gbp": "GBP",
          "usd": "USD"
        },
        "title": "Currency"
      },
      "demo": {
        "description": "Shows example data instead of yours, for presentations. Turning it off logs you out.",
        "label": "Demo mode"
      },
      "language": {
        "label": "Choose your preferred language",
        "options": {
          "en": "English",
          "fr": "Français"
        },
        "title": "Language"
      },
      "security": {
        "credentials": {
          "addPassword": "Add a password to also log in with your email.",
          "addPasswordCta": "Add password",
          "changeEmail": "Change email",
          "codeSent": "We sent a code to {{email}}. Enter it to confirm this email is yours.",
          "connected": "Email verified",
          "continue": "Continue",
          "description": "The ways you can log in to this account.",
          "emailMismatch": "Use the email of your account.",
          "emailTaken": "This email is already used by another account. Use another email, or log in with that account.",
          "linkWallet": "Link wallet",
          "linkWalletHint": "Needed to turn “Pay rewards” on or off, change your spending limit and withdraw funds.",
          "password": "Email and password",
          "passwordAdded": "Password added and email verified.",
          "passwordExists": "This account already has a password.",
          "pending": "Email not verified",
          "savePassword": "Save password",
          "title": "How you log in",
          "verifyBanner": {
            "description": "Confirm {{email}} so you can always log back in.",
            "descriptionTeam": "Confirm {{email}} so other admins can add you to their store's team.",
            "title": "Verify your email address"
          },
          "wallet": "Frak wallet"
        },
        "sessions": {
          "current": "This device",
          "description": "Devices and browsers currently logged in to your account.",
          "emptyDescription": "Devices logged in to your account appear here.",
          "emptyTitle": "No signed-in devices",
          "loadError": "We could not load your devices. Check your connection and try again.",
          "method": {
            "password": "Email and password",
            "shopify": "Shopify",
            "wallet": "Frak wallet"
          },
          "revoke": "Log out",
          "revokeDescription": "This device will need to log in again to access your account.",
          "revokeError": "We could not log out this device. Try again.",
          "revokeTitle": "Log out this device?",
          "title": "Signed-in devices"
        },
        "totp": {
          "confirm": "Confirm",
          "copyCodes": "Copy codes",
          "downloadCodes": "Download as file",
          "enable": "Set up authenticator app",
          "enabled": "Authenticator app is on",
          "manualHint": "Can't scan? Enter this setup key in the app instead:",
          "recoveryHint": "Keep these codes safe. If you lose your phone, each one works once. We won't show them again.",
          "recoveryTitle": "Save your backup codes",
          "scanHint": "Scan this QR code with an authenticator app such as Google Authenticator or Authy, then enter the 6-digit code it shows.",
          "setupError": "We could not start the setup. Try again.",
          "title": "Authenticator app"
        },
        "twoFactor": {
          "description": "Asks for a 6-digit code from an authenticator app on your phone when you log in and for sensitive actions, like publishing a campaign or managing your team.",
          "title": "2-step verification"
        }
      },
      "tabs": {
        "billing": "Billing",
        "usage": "General"
      },
      "wallet": {
        "copy": "Copy address",
        "empty": "No Frak wallet connected.",
        "hint": "Your Frak wallet. Withdrawn funds are sent here.",
        "title": "Frak wallet address"
      }
    },
    "shell": {
      "header": {
        "account": {
          "logout": "Log out",
          "settings": "Settings"
        },
        "addMerchant": "Add a store",
        "breadcrumbLabel": "Breadcrumb",
        "demoBadge": "demo",
        "demoBadgeTitle": "Demo mode is active. Click to manage settings.",
        "export": "Export",
        "myAccount": "My account"
      },
      "nav": {
        "noMerchantHint": "Add a store first"
      },
      "pages": {
        "billing": {
          "nav": "Billing"
        },
        "campaigns": {
          "nav": "Campaigns"
        },
        "campaignsAffiliateReport": {
          "nav": "TakeAds report"
        },
        "campaignsList": {
          "nav": "List",
          "title": "All campaigns"
        },
        "campaignsOverview": {
          "nav": "Overview"
        },
        "dashboard": {
          "nav": "My stores",
          "title": "My stores"
        },
        "funding": {
          "nav": "Budget"
        },
        "internal": {
          "nav": "Internal"
        },
        "internalBank": {
          "nav": "Bank"
        },
        "internalCashback": {
          "nav": "Cashback"
        },
        "internalGame": {
          "nav": "Frak Game"
        },
        "internalLookup": {
          "nav": "Lookup"
        },
        "internalPromotions": {
          "nav": "Promotions"
        },
        "internalSdkActivity": {
          "nav": "SDK activity"
        },
        "internalSetupCode": {
          "nav": "Setup code"
        },
        "members": {
          "nav": "Members",
          "title": "Members"
        },
        "merchant": {
          "nav": "Store"
        },
        "push": {
          "nav": "Push"
        },
        "pushCreate": {
          "nav": "Create"
        },
        "settings": {
          "nav": "Settings"
        },
        "setupStatus": {
          "nav": "Setup checklist"
        },
        "wallet": {
          "nav": "Frak wallet"
        }
      },
      "sections": {
        "acquisition": "Acquisition",
        "internal": "Frak",
        "preview": "Preview"
      }
    },
    "tutorial": {
      "createSalesCampaign": {
        "description": "From creation to launch, step by step.",
        "title": "Create a sales campaign"
      },
      "cta": "Go to the dashboard",
      "intro": "Two short videos to get you started with your dashboard: the guided tour, then creating a campaign.",
      "shopifyAmbassador": {
        "description": "A page on your store that explains your referral program.",
        "title": "Publish your ambassador page"
      },
      "shopifyAppearance": {
        "description": "Your logo on the sharing page, your store in the Frak app.",
        "title": "Add your logo and your store to the Frak app"
      },
      "shopifyBanner": {
        "description": "Under your store's header, on every page.",
        "title": "Add the referral banner"
      },
      "shopifyCustomerShare": {
        "description": "From the share button to the copied link. The €5 reward is an example.",
        "title": "See what your customers see"
      },
      "shopifyMore": {
        "intro": "Four more videos: your ambassador page, your logo and your store in the Frak app, the share card on your thank-you page, then what your customers see when they share.",
        "title": "Go further"
      },
      "shopifySetup": {
        "description": "From installing the app to your reward budget and your first campaign, in under three minutes.",
        "title": "Set up Frak on Shopify"
      },
      "shopifyShareButton": {
        "description": "Under the buy button, on your product pages.",
        "title": "Add the share button"
      },
      "shopifyThankYou": {
        "description": "Right after the purchase, on the thank-you and order status pages.",
        "title": "Add the share card to your thank-you page"
      },
      "shopifyTheme": {
        "intro": "Two short videos: the share button on your product pages, then the referral banner under your store's header.",
        "title": "Add Frak to your theme"
      },
      "title": "Discover the Frak dashboard",
      "videoLabel": "Video: {{title}}",
      "watch": "Watch the video: {{title}}",
      "welcomeTour": {
        "description": "The main dashboard screens, in one minute.",
        "title": "Guided tour"
      }
    },
    "welcomePopup": {
      "cta": "Got it",
      "description": "Manage your campaigns and see their results from this dashboard.",
      "title": "Welcome to the Frak dashboard"
    }
  }
}
