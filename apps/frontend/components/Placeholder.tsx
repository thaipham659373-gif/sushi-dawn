import styles from './Placeholder.module.css';

/** Khung tạm cho màn chưa làm. Thay cả file page.tsx khi làm màn thật. */
export function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <section className={styles.box}>
      <h1>{title}</h1>
      <p>{text}</p>
    </section>
  );
}
