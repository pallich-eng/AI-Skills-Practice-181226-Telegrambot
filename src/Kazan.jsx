import { useState } from 'react';
import Cheburek, { BITES } from './Cheburek.jsx';
import Balatro from './react-bits/Balatro.jsx';

const sounds = ['Хрусь!', 'Ммм', 'Ой, сік!', 'Хрум!', 'Ще трохи', 'Хрусь!'];

export default function Kazan() {
  const [eaten, setEaten] = useState(0);
  const done = eaten === BITES;

  return (
    <div className="kazan">
      <div className="kazan-oil" aria-hidden="true">
        <Balatro
          color1="#f2a81d"
          color2="#ffd766"
          color3="#b8560f"
          contrast={1.6}
          lighting={0.25}
          swirl={0.35}
          speed={0.7}
          rotationSpeed={0.4}
          intro={false}
          pixelSize={0}
          maxDevicePixelRatio={1.5}
        />
      </div>
      <button
        type="button"
        className="bite"
        onClick={() => setEaten(done ? 0 : eaten + 1)}
        aria-label={done ? 'Посмажити ще один чебурек' : 'Надкусити чебурек'}
      >
        {done ? <span className="again">Ще один!</span> : <Cheburek eaten={eaten} />}
        {eaten > 0 && !done && <span className="sound" key={eaten} aria-hidden="true">{sounds[eaten - 1]}</span>}
      </button>
      {eaten === 0 && <span className="hint" aria-hidden="true">Можна кусати</span>}
    </div>
  );
}
