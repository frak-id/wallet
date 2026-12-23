import { defineMessages } from "@/i18n";

/** Step titles (director list) and presenter notes (what to say on that screen). */
export const stepMessages = defineMessages({
    fr: {
        "home.title": "Accueil de la démo",
        "home.note":
            "Choisissez un scénario. Tout est simulé et fonctionne sans réseau.",
        "referrer.intro.title": "Camille, lectrice qui recommande",
        "referrer.intro.note":
            "Camille lit beaucoup et poste ses lectures sur Instagram. Ce soir, elle va recommander La Route du Diable depuis lisez.com : n'importe quel lecteur peut le faire, avant même d'acheter.",
        "referrer.storeHome.title": "Accueil lisez.com",
        "referrer.storeHome.note":
            "Le site lisez.com tel qu'il est. Frak s'intègre sans toucher au parcours d'achat.",
        "referrer.book.title": "Fiche livre",
        "referrer.book.note":
            "Le bouton de partage Frak vit sur la fiche livre, avant tout achat : tout lecteur peut recommander. Ici, 2 € par achat, fixés pour ce livre par l'éditeur.",
        "referrer.sharing.title": "Page de partage Frak",
        "referrer.sharing.note":
            "La page de partage explique les deux récompenses : celle de Camille et celle de son amie, calibrée sous le plafond légal de 5 % (loi Lang). Un lien unique est généré pour Camille.",
        "referrer.shareSheet.title": "Feuille de partage iOS",
        "referrer.shareSheet.note":
            "Le partage natif du téléphone : Camille choisit sa story Instagram.",
        "referrer.storyComposer.title": "Story Instagram",
        "referrer.storyComposer.note":
            "La story embarque la photo du livre et un sticker lien vers lisez.com. Frak suit l'achat via le SDK.",
        "referrer.bookShared.title": "Retour sur la fiche livre",
        "referrer.bookShared.note":
            "De retour sur lisez.com, le bloc de partage confirme que le lien est en ligne et invite Camille à suivre ses gains dans l'app Frak.",
        "referrer.install.title": "Télécharger Frak",
        "referrer.install.note":
            "Pour suivre et encaisser ses gains, Camille installe l'app Frak. Le lien conserve son identité et sa récompense.",
        "referrer.onboarding.title": "Onboarding du wallet",
        "referrer.onboarding.note":
            "Trois écrans pour comprendre : partager, gagner, encaisser. Ni mot de passe, ni seed phrase.",
        "referrer.passkey.title": "Création par passkey",
        "referrer.passkey.note":
            "Le compte est créé avec Face ID grâce aux passkeys. Dix secondes, zéro formulaire.",
        "referrer.wallet.title": "Gains de Camille",
        "referrer.wallet.note":
            "Deux heures plus tard, Inès a acheté le livre grâce à la story : 2 € à récupérer (en vrai : disponible après le délai de retour de 14 jours, accéléré pour la démo).",
        "referrer.explorer.title": "Explorer du wallet",
        "referrer.explorer.note":
            "L'explorer présente ici 8 best-sellers lisez.com : l'éditeur choisit les livres (ou tout le catalogue) qu'il ouvre au parrainage. La carte « Livres » surplombe les autres marchands, des cartes d'illustration.",
        "referrer.books.title": "Livres à recommander",
        "referrer.books.note":
            "Chaque livre ouvert au parrainage affiche sa récompense. L'éditeur règle le montant livre par livre, pour pousser un nouveau titre ou un fonds.",
        "referrer.bookDetail.title": "Fiche livre dans le wallet",
        "referrer.bookDetail.note":
            "Récompenses, résumé et « Partager ce livre » : Camille repart pour une nouvelle recommandation, sans repasser par le site. Fin du scénario 1 : place à Inès.",
        "referee.intro.title": "Inès, l'amie qui découvre",
        "referee.intro.note":
            "Retour au soir même : Inès, à Bordeaux, cherche son prochain thriller et tombe sur la story de Camille en scrollant Instagram.",
        "referee.feed.title": "Fil Instagram",
        "referee.feed.note":
            "La story de Camille apparaît en tête du fil d'Inès, avant même le contenu de lisez.com.",
        "referee.story.title": "Story de Camille",
        "referee.story.note":
            "Une recommandation authentique, d'une lectrice qu'elle connaît. Inès touche le sticker lien.",
        "referee.landing.title": "Arrivée parrainée",
        "referee.landing.note":
            "Le site reconnaît le lien de Camille : la bannière Frak offre 1 € à Inès sur son achat, une remise calibrée sous le plafond légal de 5 % (loi Lang).",
        "referee.checkout.title": "Achat express",
        "referee.checkout.note":
            "Inès paie en Apple Pay en un geste. Le tracking de l'achat est fait par le SDK Frak, le parrainage est attribué automatiquement.",
        "referee.thankYou.title": "Récompense d'Inès",
        "referee.thankYou.note":
            "La carte Frak confirme le 1 € offert à Inès. Un tap pour le récupérer, sans application à installer.",
        "referee.claim.title": "Création express",
        "referee.claim.note":
            "Le lien s'ouvre dans Safari : Face ID, passkey sur le web, et le porte-monnaie est prêt. Pas d'app nécessaire.",
        "referee.wallet.title": "Wallet d'Inès",
        "referee.wallet.note":
            "Le 1 € offert à Inès est dans son porte-monnaie web (en vrai : disponible après le délai de retour de 14 jours, accéléré pour la démo). Elle peut à son tour recommander un livre.",
        "finale.title": "Tout le monde y gagne",
        "finale.note":
            "Camille touche 2 €, Inès a 1 € offert (en vrai : après le délai de retour de 14 jours), et lisez.com réalise une vente recommandée, payée uniquement à la performance. Multiplié par chaque livre ouvert au parrainage : chaque lecteur devient un libraire.",
    },
    en: {
        "home.title": "Demo home",
        "home.note":
            "Pick a scenario. Everything is simulated and runs offline.",
        "referrer.intro.title": "Camille, the reader who recommends",
        "referrer.intro.note":
            "Camille reads a lot and posts her reads on Instagram. Tonight she will recommend La Route du Diable from lisez.com: any reader can, even before buying.",
        "referrer.storeHome.title": "lisez.com home",
        "referrer.storeHome.note":
            "lisez.com as it is. Frak plugs in without touching the purchase flow.",
        "referrer.book.title": "Book page",
        "referrer.book.note":
            "The Frak share button lives on the book page, before any purchase: every reader can recommend. Here, €2 per purchase, set for this book by the publisher.",
        "referrer.sharing.title": "Frak sharing page",
        "referrer.sharing.note":
            "The sharing page explains both rewards: Camille's, and her friend's, calibrated under the 5 % legal ceiling (loi Lang). A unique link is created for Camille.",
        "referrer.shareSheet.title": "iOS share sheet",
        "referrer.shareSheet.note":
            "The phone's native sharing: Camille picks her Instagram story.",
        "referrer.storyComposer.title": "Instagram story",
        "referrer.storyComposer.note":
            "The story carries the photo of the book and a link sticker to lisez.com. Frak tracks the purchase through the SDK.",
        "referrer.bookShared.title": "Back on the book page",
        "referrer.bookShared.note":
            "Back on lisez.com, the share block confirms the link is out and invites Camille to follow her earnings in the Frak app.",
        "referrer.install.title": "Get Frak",
        "referrer.install.note":
            "To follow and collect her earnings, Camille installs the Frak app. The link keeps her identity and her reward.",
        "referrer.onboarding.title": "Wallet onboarding",
        "referrer.onboarding.note":
            "Three screens to get it: share, earn, cash out. No password, no seed phrase.",
        "referrer.passkey.title": "Passkey sign-up",
        "referrer.passkey.note":
            "The account is created with Face ID thanks to passkeys. Ten seconds, zero forms.",
        "referrer.wallet.title": "Camille's earnings",
        "referrer.wallet.note":
            "Two hours later, Inès has bought the book through the story: €2 to collect (in real life: available after the 14-day return window, sped up for the demo).",
        "referrer.explorer.title": "Wallet explorer",
        "referrer.explorer.note":
            "The explorer shows 8 lisez.com best-sellers here: the publisher chooses which books (or the whole catalogue) to open to referral. The “Books” card sits above the other merchants, which are illustrative cards.",
        "referrer.books.title": "Books to recommend",
        "referrer.books.note":
            "Every book open to referral shows its reward. The publisher sets the amount book by book, to push a new release or backlist.",
        "referrer.bookDetail.title": "Book sheet in the wallet",
        "referrer.bookDetail.note":
            "Rewards, summary and “Share this book”: Camille is off for another recommendation, without going back to the site. End of scenario 1: over to Inès.",
        "referee.intro.title": "Inès, the friend who discovers",
        "referee.intro.note":
            "Same evening: Inès, in Bordeaux, is looking for her next thriller and comes across Camille's story while scrolling Instagram.",
        "referee.feed.title": "Instagram feed",
        "referee.feed.note":
            "Camille's story sits at the top of Inès's feed, ahead of lisez.com's own content.",
        "referee.story.title": "Camille's story",
        "referee.story.note":
            "An authentic recommendation from a reader she knows. Inès taps the link sticker.",
        "referee.landing.title": "Referred landing",
        "referee.landing.note":
            "The site recognises Camille's link: the Frak banner offers Inès €1 off her purchase, a discount calibrated under the 5 % legal ceiling (loi Lang).",
        "referee.checkout.title": "Express purchase",
        "referee.checkout.note":
            "Inès pays with Apple Pay in one touch. The Frak SDK tracks the purchase and attributes the referral automatically.",
        "referee.thankYou.title": "Inès's reward",
        "referee.thankYou.note":
            "The Frak card confirms the €1 off for Inès. One tap to collect it, no app to install.",
        "referee.claim.title": "Express sign-up",
        "referee.claim.note":
            "The link opens in Safari: Face ID, a passkey on the web, and the wallet is ready. No app needed.",
        "referee.wallet.title": "Inès's wallet",
        "referee.wallet.note":
            "Inès's €1 off is in her web wallet (in real life: available after the 14-day return window, sped up for the demo). She can now recommend a book in turn.",
        "finale.title": "Everybody wins",
        "finale.note":
            "Camille earns €2, Inès gets €1 off (in real life: after the 14-day return window), and lisez.com makes a referred sale, paid for on performance only. Multiply by every book open to referral: every reader becomes a bookseller.",
    },
});
