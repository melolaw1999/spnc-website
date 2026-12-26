import Image from "next/image";
import Link from "next/link";
import { TaobaoServiceButton } from "@/components/TaobaoServiceButton";
import { HomeProductMotion } from "@/components/HomeProductMotion";
import { publicSalesVersions } from "@/data/catalog";
import { publicContactEmail, serviceEmail, mailto } from "@/data/contacts";
import { onChocolateLabel } from "@/data/on-chocolate-label";
import styles from "./home.module.css";

const onVersionAnchors = {
  "跨境进口": "on-imported-title",
  "国产版本": "on-domestic-title",
  "一般贸易": "on-general-trade-title",
} as const;

function Arrow() {
  return <svg className={styles.arrow} viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 10h14m-6-6 6 6-6 6" />
  </svg>;
}

export default function Home() {
  const { poster } = onChocolateLabel;
  return <main className={`apple-home ${styles.home}`}>
    <HomeProductMotion />

    <section className={styles.guide} aria-labelledby="on-gallery-title">
      <div className={`container ${styles.choices}`}>
        <div className={styles.collection}>
          <div className={styles.product}>
            <Link className={styles.pack} href="/on" aria-label="ON 商品，按版本选规格与口味">
              <Image src={poster.src} width={poster.width} height={poster.height} alt="" unoptimized />
            </Link>
            <div className={styles.copy}>
              <p className={styles.brand}>OPTIMUM NUTRITION</p>
              <h2 id="on-gallery-title">探索 ON 全系列</h2>
              <p className={styles.description}>按版本选规格与口味</p>
              <Link className={styles.explore} href="/on">进入 ON 商品专区 <Arrow /></Link>
            </div>
          </div>
          <nav className={styles.versions} aria-label="按版本探索 ON 商品">
            {publicSalesVersions.map((version) => <Link key={version} href={`/on#${onVersionAnchors[version]}`}>
              <span>{version}</span><Arrow />
            </Link>)}
          </nav>
        </div>

        <nav className={styles.resources} aria-label="商品与选购帮助">
          <Link className={styles.compare} href="/versions">
            <svg className={styles.symbol} viewBox="0 0 40 40" aria-hidden="true">
              <path d="m20 4 15.5 8.5L20 21 4.5 12.5 20 4Z" />
              <path d="m4.5 20 15.5 8.5L35.5 20M4.5 27.5 20 36l15.5-8.5" />
            </svg>
            <Arrow />
            <span>版本说明</span>
            <small>了解三种销售版本</small>
          </Link>
          <Link className={styles.verify} href="/authenticity">
            <svg className={styles.symbol} viewBox="0 0 40 40" aria-hidden="true">
              <path d="M5 14V8a3 3 0 0 1 3-3h6m12 0h6a3 3 0 0 1 3 3v6M5 26v6a3 3 0 0 0 3 3h6" />
              <circle cx="20" cy="20" r="8.5" /><path d="m26 26 9 9" />
            </svg>
            <Arrow />
            <span>防伪溯源</span>
            <small>查看包装与查验方式</small>
          </Link>
        </nav>
      </div>
    </section>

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
  </main>;
}
