"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useLayoutEffect, useMemo, useState } from "react";
import { TaobaoButton } from "@/components/TaobaoButton";
import type { ProteinPageContent } from "@/features/official-protein/content";
import { readProductVariant } from "@/lib/product-variant-link";

type ImageAsset = { src: string; width: number; height: number };

export type NutritionReference = {
  flavoringEn: string;
  flavoringZh: string;
  servingsPerContainerZh: string;
  servingSizeZh: string | null;
  nutrientRows: Array<{
    key: string;
    labelEn: string;
    labelZh: string;
    amountZh: string;
    dailyValue: string | null;
  }>;
  ingredientsZh: string | null;
  allergensEn: string | null;
  allergensZh: string | null;
  directionsZh: string | null;
  insignificantSourceZh: string | null;
  dailyValueNoteZh: string;
  claims: Array<{ labelEn: string; labelZh: string }>;
};

export type OfficialProteinVariant = {
  id: string;
  sizeGroup: string;
  sizeGroupLabel: string;
  size: string;
  sizeLabel: string;
  flavor: string;
  flavorZh: string;
  availableOnOfficialSite: boolean;
  servingSize: string | null;
  servingsPerContainer: string;
  proteinPerServing: string;
  bcaaInformation: string;
  calories: number | null;
  ingredients: string | null;
  nutritionReference: NutritionReference | null;
  facts?: Array<{ label: string; value: string }>;
  directions?: string | null;
  frontImage: ImageAsset;
  nutritionImage: ImageAsset | null;
};

const metricAmount = (value: string) => value.match(/[\d.]+\s*g/i)?.[0] ?? value;

// Keep the search-parameter reader inside its own Suspense boundary. The
// packaging, controls and page copy can still be statically generated.
function VariantQuerySync({ onChange }: {
  onChange: (query: Pick<URLSearchParams, "getAll"> | null) => void;
}) {
  const query = useSearchParams();
  useLayoutEffect(() => onChange(query), [query, onChange]);
  return null;
}

export function OfficialProteinShowcase({
  variants,
  content,
}: {
  variants: OfficialProteinVariant[];
  content: ProteinPageContent;
}) {
  const defaultVariant = variants.find((item) => item.id === content.defaultVariantId) ?? variants[0];
  const [selection, setSelection] = useState({ variant: defaultVariant, invalidLink: false });
  const { variant: selectedVariant, invalidLink } = selection;
  const selectedSize = selectedVariant.sizeGroup;
  const sizeOptions = useMemo(
    () => Array.from(new Map(variants.map((item) => [item.sizeGroup, item.sizeGroupLabel])).entries()),
    [variants],
  );

  const sizeVariants = useMemo(
    () => variants.filter((item) => item.sizeGroup === selectedSize),
    [selectedSize, variants],
  );

  const applyVariantQuery = useCallback((query: Pick<URLSearchParams, "getAll"> | null) => {
    const result = readProductVariant(query, variants);
    setSelection({
      variant: result.status === "found" ? result.variant : defaultVariant,
      invalidLink: result.status === "invalid",
    });
  }, [defaultVariant, variants]);

  const selectVariant = (variant: OfficialProteinVariant) => {
    setSelection({ variant, invalidLink: false });
    const url = new URL(window.location.href);
    if (url.searchParams.has("variant")) {
      url.searchParams.set("variant", variant.id);
      try {
        window.history.replaceState(null, "", url);
      } catch {
        // Keep the selected product usable when the browser restricts history.
      }
    }
  };

  const handleSizeChange = (size: OfficialProteinVariant["sizeGroup"]) => {
    const candidates = variants.filter((item) => item.sizeGroup === size);
    const nextVariant = candidates.find((item) => item.flavor === selectedVariant.flavor) ?? candidates[0];
    if (nextVariant) selectVariant(nextVariant);
  };

  const handleFlavorChange = (id: string) => {
    const variant = sizeVariants.find((item) => item.id === id);
    if (variant) selectVariant(variant);
  };

  return <>
    <Suspense fallback={null}><VariantQuerySync onChange={applyVariantQuery} /></Suspense>
    <section className="gold-selector-hero" id={`${content.slug}-selector`}>
      <div className="container gold-selector-layout">
        <div className="gold-product-stage" aria-live="polite">
          <div className="gold-product-image">
            <Image
              key={selectedVariant.frontImage.src}
              src={selectedVariant.frontImage.src}
              alt={`${content.productAltNameZh} ${selectedVariant.sizeLabel} ${selectedVariant.flavorZh}（${selectedVariant.flavor}）产品图`}
              fill
              priority
              sizes="(max-width: 860px) 92vw, 48vw"
            />
            <span
              className="gold-product-lighting"
              style={{
                WebkitMaskImage: `url("${selectedVariant.frontImage.src}")`,
                maskImage: `url("${selectedVariant.frontImage.src}")`,
              }}
              aria-hidden="true"
            />
          </div>
          <p className="gold-image-caption">{selectedVariant.sizeLabel} · {selectedVariant.flavorZh}</p>
        </div>

        <div className="gold-product-copy">
          <div className="eyebrow">{content.eyebrow}</div>
          <h1 aria-label={content.productNameZh}>
            {content.productNameLines
              ? content.productNameLines.map((line) => <span key={line}>{line}</span>)
              : content.productNameZh}
          </h1>
          <p className="gold-intro">{content.intro}</p>
          {content.relatedVersions && <nav className="gold-version-links" aria-label="其他销售版本">
            <span>其他版本</span>
            {content.relatedVersions.map((version) => <Link href={version.href} key={version.href}>{version.label} →</Link>)}
          </nav>}

          <div className="gold-selector-panel" aria-label={content.selectorAria}>
            <label>
              <span>规格</span>
              <select
                aria-label={`${content.productNameZh}规格`}
                data-testid={`${content.slug}-size-select`}
                value={selectedSize}
                onChange={(event) => handleSizeChange(event.target.value as OfficialProteinVariant["sizeGroup"])}
              >
                {sizeOptions.map(([size, label]) => {
                  const group = variants.filter((item) => item.sizeGroup === size);
                  return <option value={size} key={size}>{label} · {group.length} 种口味</option>;
                })}
              </select>
            </label>
            <label>
              <span>口味</span>
              <select
                aria-label={`${content.productNameZh}口味`}
                data-testid={`${content.slug}-flavor-select`}
                value={selectedVariant.id}
                onChange={(event) => handleFlavorChange(event.target.value)}
              >
                {sizeVariants.map((variant) => <option value={variant.id} key={variant.id}>
                  {variant.flavorZh} · {variant.sizeLabel}
                </option>)}
              </select>
            </label>
          </div>

          <div className="gold-selection-summary" aria-live="polite">
            <div>
              <span>{invalidLink ? "默认展示" : "当前选择"}</span>
              <strong>{selectedVariant.sizeLabel} · {selectedVariant.flavorZh}</strong>
              {invalidLink && <p>此链接未能定位到当前产品的规格和口味，请重新选择。</p>}

            </div>
          </div>
          <dl className="gold-facts">
            {(selectedVariant.facts ?? [
              { label: "每份蛋白质", value: metricAmount(selectedVariant.proteinPerServing) },
              { label: "每份 BCAA", value: metricAmount(selectedVariant.bcaaInformation) },
              { label: "每份热量", value: selectedVariant.calories === null ? "以标签为准" : `${selectedVariant.calories} 千卡` },
              { label: "每桶份数", value: selectedVariant.servingsPerContainer.replace(" Servings", " 份") },
            ]).map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
          </dl>
          {content.factsNote ? <p className="gold-facts-note">{content.factsNote}</p> : null}

          <p className="gold-serving">每份用量：{selectedVariant.nutritionReference?.servingSizeZh || selectedVariant.servingSize || "请以实际包装标签为准"}</p>
          <div className="actions actions-left gold-actions">
            <TaobaoButton label="前往淘宝店查看在售商品" />
          </div>
          <p className="gold-role-note">规格、口味与实时库存以淘宝商品页为准。</p>
        </div>
      </div>
    </section>

    <section className="gold-info-section" aria-labelledby={`${content.slug}-information-title`}>
      <div className="container gold-info-layout">
        <header className="gold-info-heading">
          <div className="eyebrow">产品信息</div>
          <h2 id={`${content.slug}-information-title`}>{content.infoTitle}</h2>
          <p>{content.infoIntro}</p>
        </header>

        <div className="gold-info-accordions">
          <details open>
            <summary><span>产品概览</span></summary>
            <div className="gold-info-content">
              <h3>{content.overviewTitle}</h3>
              {content.overview.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </details>

          <details open>
            <summary><span>产品特点</span></summary>
            <div className="gold-info-content">
              <ul className="gold-benefit-list">
                {content.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}
              </ul>
            </div>
          </details>

          <details open>
            <summary><span>建议食用方式</span></summary>
            <div className="gold-info-content gold-use-content">
              <div className="gold-use-current">
                <span>当前选择</span>
                <strong>{selectedVariant.sizeLabel} · {selectedVariant.flavorZh}</strong>
                <p>{selectedVariant.nutritionReference?.directionsZh || selectedVariant.directions || "当前没有可核对的冲调说明，请以实际包装标签为准。"}</p>
              </div>
              <ul>{content.suggestedUseNotes.map((note) => <li key={note}>{note}</li>)}</ul>
            </div>
          </details>
        </div>
      </div>
    </section>

    <section className="gold-nutrition-section" id={`${content.slug}-nutritional-information`}>
      <div className="container gold-nutrition-layout">
        <div className="gold-nutrition-copy">
          <div className="eyebrow">营养信息</div>
          <h2>{content.nutritionTitle || "对应营养成分标签"}</h2>
          <p>当前展示：<strong>{selectedVariant.sizeLabel} · {selectedVariant.flavorZh}</strong></p>
          <p className="muted">{content.nutritionIntro || "切换上方规格与口味后，营养成分和配料信息会同步更新。"}</p>
          <details className="gold-ingredients">
            <summary>{selectedVariant.ingredients ? "英文配料原文" : "配料与过敏原"}</summary>
            <p>{selectedVariant.ingredients || "配料与过敏原请查看对应实物标签，购买前也可联系淘宝店客服核对。"}</p>
          </details>
          <div className="notice">标签内容可能因销售地区、规格和批次不同而变化，请以淘宝订单与实际到货包装为准。</div>
        </div>

        <div className="gold-label-stack" aria-live="polite">
          <div className={`gold-nutrition-stage${selectedVariant.nutritionImage ? "" : selectedVariant.facts ? " is-fact-sheet" : " is-missing"}`}>
            {selectedVariant.nutritionImage ? <Image
              key={selectedVariant.nutritionImage.src}
              className="gold-nutrition-image"
              src={selectedVariant.nutritionImage.src}
              alt={`${content.productAltNameZh} ${selectedVariant.sizeLabel} ${selectedVariant.flavorZh} 英文营养标签资料`}
              width={selectedVariant.nutritionImage.width}
              height={selectedVariant.nutritionImage.height}
              sizes="(max-width: 860px) 92vw, 56vw"
            /> : selectedVariant.facts ? <article className="gold-front-facts-card">
              <div className="eyebrow">包装正面</div>
              <h3>{selectedVariant.sizeLabel} · {selectedVariant.flavorZh}</h3>
              <dl>{selectedVariant.facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
              <div className="gold-front-facts-copy">
                <strong>配料与标签</strong>
                <p>{selectedVariant.nutritionReference?.ingredientsZh || selectedVariant.ingredients || "请以实际到货包装标签为准。"}</p>
              </div>
              <p className="gold-front-facts-note">营养成分、配料与食用方式请以实际到货包装为准。</p>
            </article> : <div className="gold-nutrition-missing">
              <strong>完整营养标签请查看实际包装</strong>
              <p>不同规格与批次的营养成分可能存在差异，请以实际到货包装为准。</p>
            </div>}
          </div>

          {selectedVariant.nutritionReference ? <article className="gold-translation-card">
            <header className="gold-translation-header">
              <div>
                <span className="gold-reference-badge">仅供参考</span>
                <h3>{content.translationTitle || "中文标签对照"}</h3>
              </div>
              <p>中文对照便于阅读；营养、配料及过敏原信息请以英文原标签和实际到货包装为准。</p>
            </header>

            <dl className="gold-label-summary">
              <div><dt>口味</dt><dd>{selectedVariant.flavorZh}</dd></div>
              <div><dt>调味方式</dt><dd>{selectedVariant.nutritionReference.flavoringZh}</dd></div>
              <div><dt>每桶份数</dt><dd>{selectedVariant.nutritionReference.servingsPerContainerZh}</dd></div>
              <div><dt>每份用量</dt><dd>{selectedVariant.nutritionReference.servingSizeZh || "请以包装为准"}</dd></div>
            </dl>

            <div className="gold-table-scroll">
              <table className="gold-nutrient-table">
                <thead><tr><th>营养项目</th><th>每份含量</th><th>每日参考值</th></tr></thead>
                <tbody>
                  <tr><th>热量</th><td>{selectedVariant.calories === null ? "—" : `${selectedVariant.calories} 千卡`}</td><td>—</td></tr>
                  {selectedVariant.nutritionReference.nutrientRows.map((row) => <tr key={row.key}>
                    <th>{row.labelZh}</th>
                    <td>{row.amountZh}</td>
                    <td>{row.dailyValue || "—"}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>

            <div className="gold-label-sections">
              <section>
                <h4>配料</h4>
                <p>{selectedVariant.nutritionReference.ingredientsZh || "暂无可核对的中文配料对照。"}</p>
                <details><summary>查看英文配料原文</summary><p lang="en">{selectedVariant.ingredients}</p></details>
              </section>
              <section>
                <h4>过敏原</h4>
                <p>{selectedVariant.nutritionReference.allergensZh || "请查看英文原标签。"}</p>
                {selectedVariant.nutritionReference.allergensEn ? <details><summary>查看过敏原原文</summary><p lang="en">{selectedVariant.nutritionReference.allergensEn}</p></details> : null}
              </section>
              <section>
                <h4>冲调方式</h4>
                <p>{selectedVariant.nutritionReference.directionsZh || "请以实际包装说明为准。"}</p>
              </section>
              <section>
                <h4>标签声明</h4>
                <ul>{selectedVariant.nutritionReference.claims.map((claim) => <li key={claim.labelEn}>{claim.labelZh}</li>)}</ul>
              </section>
            </div>

            <footer className="gold-translation-notes">
              {selectedVariant.nutritionReference.insignificantSourceZh ? <p>{selectedVariant.nutritionReference.insignificantSourceZh}</p> : null}
              <p>{selectedVariant.nutritionReference.dailyValueNoteZh}</p>
              <strong>中文内容仅供阅读参考，不作为商品标签或购买承诺。</strong>
            </footer>
          </article> : null}
        </div>
      </div>
    </section>

    <section className="gold-faq-section" aria-labelledby={`${content.slug}-faq-title`}>
      <div className="container gold-faq-layout">
        <header className="gold-faq-heading">
          <div className="eyebrow">常见问题</div>
          <h2 id={`${content.slug}-faq-title`}>购买与收货常见问题</h2>
          <p>从量勺、桶身和粉末状态，到防伪、版本与保存方式，先在这里快速核对。</p>
        </header>

        <div className="gold-faq-list">
          {content.faqs.map((faq, index) => <details key={faq.question} open={index === 0}>
            <summary>
              <span className="gold-faq-number">{String(index + 1).padStart(2, "0")}</span>
              <span>{faq.question}</span>
            </summary>
            <div className="gold-faq-answer">
              <p>{faq.answer}</p>
              {faq.href && faq.linkLabel ? <a href={faq.href}>{faq.linkLabel}<span aria-hidden="true"> →</span></a> : null}
            </div>
          </details>)}
        </div>

        <div className="gold-faq-note">如包装存在开裂、漏粉、封签异常、明显受潮或异味，请勿继续食用；保留商品、外箱、订单和照片后提交售后登记。</div>
      </div>
    </section>
  </>;
}
