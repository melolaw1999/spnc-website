import Link from "next/link";
import { TaobaoServiceButton } from "@/components/TaobaoServiceButton";
import { HomeProductMotion } from "@/components/HomeProductMotion";
import { ProductStory } from "@/components/story/ProductStory";
import { publicSalesVersions } from "@/data/catalog";
import { homeLines } from "@/data/home-lines";
import { publicContactEmail, serviceEmail, mailto } from "@/data/contacts";
import styles from "./home.module.css";

const onVersionAnchors = {
  "跨境进口": "on-imported-title",
  "国产版本": "on-domestic-title",
  "一般贸易": "on-general-trade-title",
} as const;

// Inspired by Prismic course-fizzi-next BigText & CircleText (Apache-2.0).
// SPNC, 2026-12-26: original Chinese typography, SVG lettering and navigation.
function Signature() {
  return <section className={styles.signature} aria-labelledby="spnc-signature" data-story-chapter="6">
    <div className={styles.endline}>
      <h2 id="spnc-signature"><span>为下一次</span><strong>突破</strong></h2>
      <svg className={styles.seal} viewBox="0 0 200 200" aria-hidden="true" fill="currentColor">
        <defs><path id="spnc-type-orbit" d="M100 100m-79 0a79 79 0 1 1 158 0a79 79 0 1 1-158 0" /></defs>
        <text className={styles.ring} fontSize="14" fontWeight="700" letterSpacing="2">
          <textPath href="#spnc-type-orbit" textLength="494" lengthAdjust="spacing">
            SOUTHERN PERFORMANCE NUTRITION · 理想营养 ·
          </textPath>
        </text>
        <text x="100" y="113" textAnchor="middle" fontSize="43" fontWeight="900" letterSpacing="-3">SPNC</text>
      </svg>
    </div>
    <nav aria-label="更多选购与售后">
      <Link href="/on">进入 ON 商品专区 <span aria-hidden="true">↗</span></Link>
      <Link href="/support">售后登记 <span aria-hidden="true">↗</span></Link>
    </nav>
  </section>;
}

export default function Home() {
  return <main className={`apple-home ${styles.home}`}>
    <HomeProductMotion />
    <ProductStory lines={homeLines}
      heading={<h2 key="gallery-title" id="on-gallery-title">探索 ON 全系列</h2>}
      versions={<nav key="versions" className={styles.versions} aria-label="按版本探索 ON 商品">
        {publicSalesVersions.map((version) => <Link key={version} href={`/on#${onVersionAnchors[version]}`}>
          {version}<span aria-hidden="true">↗</span>
        </Link>)}
      </nav>}
      verify={<Link key="verification" href="/authenticity">防伪溯源 <span aria-hidden="true">↗</span></Link>}
    />
    <Signature />
    <section className={`container ${styles.contact}`} aria-labelledby="home-contact-title">
      <div className={styles.contactService}>
        <h2 id="home-contact-title">联系我们</h2>
        <TaobaoServiceButton />
      </div>
      <a className={styles.email} href={mailto(publicContactEmail)}>
        <small>品牌合作 / 通用联系</small><span>{publicContactEmail}</span>
      </a>
      <a className={styles.email} href={mailto(serviceEmail)}>
        <small>售后客服 / 消费者咨询</small><span>{serviceEmail}</span>
      </a>
    </section>
    <details className={`container ${styles.licenses}`}>
      <summary>开源许可</summary>
      <a href="/licenses/fizzi-NOTICE.txt">动效来源与改编说明</a>
      <a href="/licenses/fizzi-Apache-2.0.txt">Apache License 2.0</a>
    </details>
  </main>;
}
