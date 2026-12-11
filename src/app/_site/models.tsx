"use client";

import Image from "next/image";
import { useState } from "react";
import css from "./site.module.css";

export type LiftModel = {
  key: string;
  category: "passenger" | "panoramic" | "freight";
  name: string;
  kind: string;
  code: string;
  text: string;
  photo: string;
  photoAlt: string;
  // Where the photo is cropped, as in the design.
  focus: string;
  spec: string;
  stops: string;
};

type Category = "all" | LiftModel["category"];

// The lift models with their filter (tabs above the cards, as in the design).
export function ModelCards({ models, labels }: { models: LiftModel[]; labels: { filter: string } & Record<Category, string> }) {
  const [shown, setShown] = useState<Category>("all");
  // Cards animate in only after the visitor picks a tab, not on page load.
  const [changed, setChanged] = useState(false);
  const categories: Category[] = ["all", "passenger", "panoramic", "freight"];
  const visible = models.filter((model) => shown === "all" || model.category === shown);
  return (
    <>
      <div role="tablist" aria-label={labels.filter} className={css.tabs}>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            role="tab"
            aria-selected={shown === category}
            aria-controls="site-models"
            className={css.tab}
            onClick={() => {
              setShown(category);
              setChanged(true);
            }}>
            {labels[category]}
          </button>
        ))}
      </div>
      <ul
        key={shown}
        id="site-models"
        role="tabpanel"
        data-changed={changed || undefined}
        className={`${css.modelGrid} ${css.cleanList}`}>
        {visible.map((model) => (
          <li key={model.key} className={css.card}>
            <header className={css.modelHead}>
              <hgroup className={css.cardHead}>
                <h3 className={css.cardTitle}>{model.name}</h3>
                <p className={css.cardKind}>{model.kind}</p>
              </hgroup>
              <p className={css.code}>{model.code}</p>
            </header>
            <figure className={css.modelPhoto}>
              <Image src={model.photo} alt={model.photoAlt} fill sizes="(max-width: 1200px) 100vw, 302px" className={css[model.focus]} />
            </figure>
            <p className={css.cardText}>{model.text}</p>
            <footer className={css.modelFoot}>
              <p className={css.spec}>{model.spec}</p>
              <p className={css.stops}>{model.stops}</p>
            </footer>
          </li>
        ))}
      </ul>
    </>
  );
}
