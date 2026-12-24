import { motion } from "framer-motion";
import {
  CheckCircle2,
  Heart,
  HeartHandshake,
  MessageCircle,
  Mic,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export function LandingPage() {
  const { t } = useTranslation();

  const trustItems = [
    { icon: <Users className="h-4 w-4 text-berry" />, text: t("landing.trustProfiles") },
    { icon: <Mic className="h-4 w-4 text-accent" />, text: t("landing.trustLanguages") },
    { icon: <ShieldCheck className="h-4 w-4 text-teal" />, text: t("landing.trustApproval") },
  ];

  const features = [
    {
      icon: <Heart className="h-5 w-5 text-accent" />,
      bg: "bg-petal/55",
      title: t("landing.f1Title"),
      desc: t("landing.f1Desc"),
    },
    {
      icon: <Mic className="h-5 w-5 text-teal" />,
      bg: "bg-aqua/55",
      title: t("landing.f2Title"),
      desc: t("landing.f2Desc"),
    },
    {
      icon: <MessageCircle className="h-5 w-5 text-ink" />,
      bg: "bg-cream",
      title: t("landing.f3Title"),
      desc: t("landing.f3Desc"),
    },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Minimal Crisp Header */}
      <header className="sticky top-0 z-30 border-b border-border-soft/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-brand text-accent shadow-sm sm:h-10 sm:w-10">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="whitespace-nowrap text-[18px] font-extrabold leading-tight tracking-[-0.035em] text-ink">
                {t("app.name")}
              </h1>
              <p className="hidden text-[11px] font-medium text-ink-muted sm:block">
                {t("app.tagline")}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <GoogleSignInButton size="sm" className="hidden sm:inline-flex" />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
        <section className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
          {/* Copy Column */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="text-center lg:text-left"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-cream px-3.5 py-1.5 text-xs font-bold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-berry" />
              {t("landing.badge")}
            </span>

            <h2 className="mt-5 text-[34px] font-extrabold leading-[1.12] tracking-[-0.035em] text-ink sm:text-[48px] lg:text-[52px]">
              {t("landing.headline")}
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg lg:mx-0">
              {t("landing.subheadline")}
            </p>

            {/* Primary Single-Click Google Sign-In CTA */}
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
              <GoogleSignInButton className="w-full sm:w-auto" />
            </div>

            {/* Trust Badges */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 lg:justify-start">
              {trustItems.map((item) => (
                <div
                  key={item.text}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-ink"
                >
                  {item.icon}
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Decorative Anonymous Card Preview (zero real PII exposed) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto w-full max-w-[340px] sm:max-w-[360px]"
          >
            <div className="relative mx-auto h-[410px] w-full">
              {/* Background Stacked Aqua Card */}
              <div
                aria-hidden="true"
                className="absolute inset-x-4 bottom-2 top-6 rotate-[6deg] rounded-[2rem] border border-border-soft bg-aqua/55 shadow-md"
              />
              {/* Background Stacked Butter Cream Card */}
              <div
                aria-hidden="true"
                className="absolute inset-x-3 bottom-1 top-3 -rotate-[5deg] rounded-[2rem] border border-border-soft bg-cream shadow-md"
              />

              {/* Front Preview Card */}
              <div className="glass-deck-card relative flex h-full flex-col overflow-hidden rounded-[2rem]">
                <div className="relative flex h-44 flex-col items-center justify-center bg-gradient-to-br from-petal via-petal/65 to-cream">
                  <div className="absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-[11px] font-extrabold text-cream shadow-sm">
                      <Sparkles className="h-3 w-3 text-accent" />
                      {t("landing.previewMatch")}
                    </span>
                    <span className="rounded-full bg-berry px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                      {t("landing.previewCatalog")}
                    </span>
                  </div>

                  <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-berry to-accent text-white shadow-lg">
                    <HeartHandshake className="h-9 w-9" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5 text-center">
                  <h3 className="text-xl font-extrabold text-ink">{t("landing.previewName")}</h3>
                  <p className="mt-1 text-xs font-medium text-ink-muted">
                    {t("landing.previewSub")}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-soft px-2.5 py-1 text-[11px] font-bold text-leaf">
                      <CheckCircle2 className="h-3 w-3" />
                      {t("landing.previewTag1")}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-aqua/45 px-2.5 py-1 text-[11px] font-bold text-ink">
                      <CheckCircle2 className="h-3 w-3" />
                      {t("landing.previewTag2")}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-ink">
                      <CheckCircle2 className="h-3 w-3 text-berry" />
                      {t("landing.previewTag3")}
                    </span>
                  </div>

                  {/* Mock Dock */}
                  <div className="mt-auto flex items-center justify-center gap-4 pt-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-border-soft bg-white text-pass shadow-xs">
                      <X className="h-5 w-5 stroke-[2.5]" />
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-cream text-accent shadow-xs">
                      <Star className="h-4 w-4 fill-accent" />
                    </span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-accent shadow-md">
                      <Heart className="h-5 w-5 fill-accent" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Feature Highlights */}
        <section className="mt-20 sm:mt-24">
          <h3 className="text-center text-2xl font-extrabold tracking-[-0.025em] text-ink sm:text-3xl">
            {t("landing.featuresTitle")}
          </h3>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
            {features.map((feat) => (
              <div
                key={feat.title}
                className="rounded-[24px] border border-border-soft bg-white p-6 shadow-xs transition-all hover:border-ink"
              >
                <div
                  className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl ${feat.bg}`}
                >
                  {feat.icon}
                </div>
                <h4 className="text-base font-extrabold text-ink">{feat.title}</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{feat.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom CTA Strip */}
        <section className="mt-16 rounded-[28px] bg-brand px-6 py-10 text-center text-white sm:px-10 sm:py-12">
          <h3 className="text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl">
            {t("landing.ctaTitle")}
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-white/75 sm:text-base">
            {t("landing.ctaSubtitle")}
          </p>
          <div className="mt-6 flex justify-center">
            <GoogleSignInButton />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border-soft px-4 py-6 text-center text-xs font-medium text-ink-muted">
        {t("landing.footerNote")}
      </footer>
    </div>
  );
}
