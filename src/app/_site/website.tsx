import { Building2, CircleCheck, HardHat, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { Afacad_Flux, Instrument_Sans, Source_Code_Pro } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { getTranslator } from "@/i18n/server";
import { sendQuoteRequestAction } from "./actions";
import { SiteMenu } from "./menu";
import { ModelCards, type LiftModel } from "./models";
import { SiteMotion } from "./motion";
import { QuoteForm } from "./quote-form";
import css from "./site.module.css";

// The typefaces of the design, loaded for this page only.
const display = Afacad_Flux({ variable: "--font-site-display", subsets: ["latin"], weight: ["600"] });
const text = Instrument_Sans({ variable: "--font-site-text", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = Source_Code_Pro({ variable: "--font-site-mono", subsets: ["latin"], weight: ["500"] });

// The public website (Figma "sky-tech", Desktop - 2): one page, its sections
// reached from the header. What the visitor may do is ask for a quote; clients
// sign in to their portal.
export async function Website() {
  const { t } = await getTranslator();

  const services = [
    { key: "new", icon: <Building2 size={24} aria-hidden /> },
    { key: "modern", icon: <HardHat size={24} aria-hidden /> },
    { key: "maint", icon: <ShieldCheck size={24} aria-hidden /> },
  ] as const;

  const models: LiftModel[] = [
    {
      key: "skyline",
      category: "passenger",
      name: "SkyLine MRL-400",
      kind: t("site.model.skyline.kind"),
      code: "STL-400",
      text: t("site.model.skyline.text"),
      photo: "/site/model-skyline.jpg",
      photoAlt: t("site.model.skyline.image"),
      focus: "focusCenter",
      spec: "1,000 kg · 2.5 m/s",
      stops: t("site.model.stops", { count: 24 }),
    },
    {
      key: "aeroview",
      category: "panoramic",
      name: "AeroView Glass-650",
      kind: t("site.model.aeroview.kind"),
      code: "STL-650",
      text: t("site.model.aeroview.text"),
      photo: "/site/model-aeroview.jpg",
      photoAlt: t("site.model.aeroview.image"),
      focus: "focusAeroview",
      spec: "1,250 kg · 1.6 m/s",
      stops: t("site.model.stops", { count: 18 }),
    },
    {
      key: "titan",
      category: "freight",
      name: "TitanCargo HD-2500",
      kind: t("site.model.titan.kind"),
      code: "STL-2500",
      text: t("site.model.titan.text"),
      photo: "/site/model-titancargo.jpg",
      photoAlt: t("site.model.titan.image"),
      focus: "focusTitan",
      spec: "2,500 kg · 1.0 m/s",
      stops: t("site.model.stops", { count: 12 }),
    },
  ];

  return (
    <SiteMotion className={`${css.site} ${display.variable} ${text.variable} ${mono.variable}`}>
      <section className={css.heroWrap}>
        <section className={css.hero} aria-labelledby="site-hero-title">
          <header className={css.header}>
            <Link href="/" className={css.logo} aria-label={t("site.home")}>
              <Image src="/site/logo.png" alt="" fill sizes="104px" priority />
            </Link>
            <nav aria-label={t("site.nav.label")} className={css.nav}>
              <a href="#services">{t("site.nav.services")}</a>
              <a href="#models">{t("site.nav.models")}</a>
              <a href="#safety">{t("site.nav.safety")}</a>
              <a href="#contact">{t("site.nav.contact")}</a>
            </nav>
            <nav aria-label={t("site.nav.signIn")} className={css.headerActions}>
              <Link href="/login" className={css.signIn}>
                {t("site.nav.signIn")}
              </Link>
              <a href="#contact" className={css.headerCta}>
                {t("site.cta.quote")}
              </a>
            </nav>
            <SiteMenu open={t("site.nav.openMenu")} close={t("site.nav.closeMenu")}>
              <nav aria-label={t("site.nav.label")}>
                <a href="#services">{t("site.nav.services")}</a>
                <a href="#models">{t("site.nav.models")}</a>
                <a href="#safety">{t("site.nav.safety")}</a>
                <a href="#contact">{t("site.nav.contact")}</a>
              </nav>
              <nav aria-label={t("site.nav.signIn")}>
                <Link href="/login">{t("site.nav.signIn")}</Link>
                <a href="#contact" className={css.menuCta}>
                  {t("site.cta.quote")}
                </a>
              </nav>
            </SiteMenu>
          </header>

          <article className={css.heroBody}>
            <section className={css.heroText}>
              <h1 id="site-hero-title" className={css.heroTitle}>
                {t("site.hero.title")}
              </h1>
              <p className={css.heroLead}>{t("site.hero.text")}</p>
              <nav className={css.heroActions} aria-label={t("site.cta.quote")}>
                <a href="#contact" className={css.primary}>
                  {t("site.cta.quote")}
                </a>
                <a href="#models" className={css.secondary}>
                  {t("site.cta.models")}
                </a>
              </nav>
              <dl className={css.metrics} aria-label={t("site.metrics.label")}>
                <section className={css.metric}>
                  <dt className={css.metricLabel}>{t("site.metric.availability")}</dt>
                  <dd className={css.metricValue}>99.94%</dd>
                </section>
                <section className={css.metric}>
                  <dt className={css.metricLabel}>{t("site.metric.response")}</dt>
                  <dd className={css.metricValue}>&lt; 45 min</dd>
                </section>
                <section className={css.metric}>
                  <dt className={css.metricLabel}>{t("site.metric.installations")}</dt>
                  <dd className={css.metricValue}>1,420+</dd>
                </section>
              </dl>
            </section>
            <figure className={css.heroImage}>
              <Image src="/site/hero.jpg" alt={t("site.hero.image")} fill sizes="(max-width: 1200px) 100vw, 629px" priority />
            </figure>
          </article>
        </section>
      </section>

      <section id="services" className={css.services} aria-labelledby="site-services-title">
        <article className={css.inner}>
          <h2 id="site-services-title" className={css.servicesTitle} data-reveal>
            {t("site.services.title")}
          </h2>
          <p className={css.servicesLead} data-reveal>{t("site.services.text")}</p>
          <ul className={`${css.serviceGrid} ${css.cleanList}`}>
            {services.map((service) => (
              <li key={service.key} className={css.serviceCard} data-reveal>
                <figure className={css.iconTile}>{service.icon}</figure>
                <hgroup className={css.cardHead}>
                  <h3 className={css.cardTitle}>{t(`site.service.${service.key}.title`)}</h3>
                  <p className={css.cardKind}>{t(`site.service.${service.key}.kind`)}</p>
                </hgroup>
                <p className={css.cardText}>{t(`site.service.${service.key}.text`)}</p>
                <footer className={css.cardFoot}>
                  <a href="#contact" className={css.cardLink}>
                    {t(`site.service.${service.key}.link`)}
                    <Image src="/site/arrow.svg" alt="" width={16} height={16} />
                  </a>
                </footer>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section id="safety" className={css.safety} aria-labelledby="site-safety-title">
        <figure className={css.safetyArt}>
          <span className={css.glow} aria-hidden>
            <Image src="/site/glow.svg" alt="" width={534} height={783} unoptimized />
          </span>
          <span className={css.safetyPhoto}>
            <Image src="/site/safety-elevator.png" alt={t("site.safety.image")} fill sizes="(max-width: 1200px) 347px, 558px" />
          </span>
        </figure>
        <article className={css.safetyText}>
          <h2 id="site-safety-title" className={css.safetyTitle}>
            {t("site.safety.title")}
          </h2>
          <p className={css.safetyLead}>{t("site.safety.text")}</p>
          <ul className={css.points}>
            {(["point1", "point2", "point3"] as const).map((point) => (
              <li key={point}>
                <CircleCheck size={20} aria-hidden />
                {t(`site.safety.${point}`)}
              </li>
            ))}
          </ul>
          <a href="#contact" className={css.safetyCta}>
            {t("site.safety.cta")}
          </a>
        </article>
      </section>

      <section id="models" className={css.models} aria-labelledby="site-models-title">
        <article className={css.inner}>
          <header className={css.modelsHead} data-reveal>
            <hgroup>
              <h2 id="site-models-title" className={css.sectionTitle}>
                {t("site.models.title")}
              </h2>
              <p className={css.modelsLead}>{t("site.models.text")}</p>
            </hgroup>
          </header>
          <ModelCards
            models={models}
            labels={{
              filter: t("site.models.filter"),
              all: t("site.models.all"),
              passenger: t("site.models.passenger"),
              panoramic: t("site.models.panoramic"),
              freight: t("site.models.freight"),
            }}
          />
        </article>
      </section>

      <section id="contact" className={css.quote} aria-labelledby="site-quote-title">
        <article className={`${css.inner} ${css.quoteGrid}`}>
          <section data-reveal>
            <h2 id="site-quote-title" className={css.quoteTitle}>
              {t("site.quote.title")}
            </h2>
            <p className={css.quoteLead}>{t("site.quote.text")}</p>
            <dl className={css.contactCard} aria-label={t("site.contact.label")}>
              <section className={css.contactRow}>
                <Phone size={20} aria-hidden />
                <section>
                  <dt>{t("site.contact.dispatch")}</dt>
                  <dd className={css.mono}>
                    <a href="tel:+3225550148">+32 2 555 0148</a>
                  </dd>
                </section>
              </section>
              <section className={css.contactRow}>
                <Mail size={20} aria-hidden />
                <section>
                  <dt>{t("site.contact.desk")}</dt>
                  <dd>
                    <a href="mailto:projects@skytechlift.com">projects@skytechlift.com</a>
                  </dd>
                </section>
              </section>
              <section className={css.contactRow}>
                <MapPin size={20} aria-hidden />
                <section>
                  <dt>{t("site.contact.hq")}</dt>
                  <dd>Rue de l&apos;Industrie 42, 1040 Brussels</dd>
                </section>
              </section>
            </dl>
          </section>
          <section className={css.formCard} data-reveal>
            <QuoteForm
              action={sendQuoteRequestAction}
              labels={{
                name: t("site.form.name"),
                namePlaceholder: t("site.form.namePlaceholder"),
                email: t("site.form.email"),
                emailPlaceholder: t("site.form.emailPlaceholder"),
                service: t("site.form.service"),
                services: [
                  { value: "new_installation", label: t("site.form.serviceNew") },
                  { value: "modernization", label: t("site.form.serviceModern") },
                  { value: "maintenance", label: t("site.form.serviceMaint") },
                  { value: "repair", label: t("site.form.serviceRepair") },
                ],
                floors: t("site.form.floors"),
                notes: t("site.form.notes"),
                notesPlaceholder: t("site.form.notesPlaceholder"),
                note: t("site.form.note"),
                send: t("site.form.send"),
                sending: t("site.form.sending"),
              }}
            />
          </section>
        </article>
      </section>
    </SiteMotion>
  );
}
