import Kazan from './Kazan.jsx';
import OrderForm from './OrderForm.jsx';
import ClickSpark from './react-bits/ClickSpark.jsx';
import CurvedLoop from './react-bits/CurvedLoop.jsx';

const rules = [
  ['Тримайте вертикально', 'Сік усередині. Гравітація зовні. Не знайомте їх завчасно.'],
  ['Кусайте з кутка', 'Спершу маленький укус, потім довгий видих. Він щойно з олії.'],
  ['Нахиліться вперед', 'Це не уклін чебуреку, хоча він заслужив. Це порятунок сорочки.'],
];

export default function App() {
  return (
    <ClickSpark sparkColor="#b3261e" shape="dot" sparkSize={9} sparkCount={10} sparkRadius={44} gravity={120}>
      <header className="hero">
        <h1>Чебуреки</h1>
        <div className="hero-copy">
          <p>Гарячі, хрусткі, на замовлення. Напишіть, скільки й яких, а ми зв'яжемося з вами.</p>
          <a className="button" href="#order">Замовити чебуреки</a>
        </div>
        <Kazan />
      </header>

      <main>
        <div className="marquee" aria-hidden="true">
          <CurvedLoop
            marqueeText="Хрустить ✦ парує ✦ капає на сорочку"
            separator="✦"
            shape="wave"
            curveAmount={90}
            fontSize={84}
            fontWeight={400}
            speed={1.4}
            scrollBoost={0.6}
          />
        </div>

        <section className="rules">
          <h2>Як їсти й не&nbsp;постраждати</h2>
          <ol>
            {rules.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="order" id="order">
          <div className="order-copy">
            <h2>Беріть, поки гарячі</h2>
            <p>Залиште телефон або пошту, достатньо чогось одного.</p>
          </div>
          <OrderForm />
        </section>
      </main>
    </ClickSpark>
  );
}
