import styled from 'styled-components';

/** What the stage draws on the map. Sizes are in the map's own pixels (32 for a tile), so everything grows with the map */
export const StageLayerStyle = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;

  .frame {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
    box-shadow: 0 0 0 6000px rgba(10, 10, 18, 0.5);
    outline: 2px solid rgba(255, 255, 255, 0.85);
  }
  .frame-layer {
    position: absolute;
    inset: 0;
  }
  .frame-picture {
    position: absolute;
    top: 50%;
    left: 50%;
    max-width: 100%;
    max-height: 100%;
    transform: translate(-50%, -50%) scale(2);
    image-rendering: pixelated;
  }
  && .frame-handle {
    position: absolute;
    top: -30px;
    left: -2px;
    padding: 4px 10px;
    border-radius: 6px 6px 0 0;
    background: rgba(255, 255, 255, 0.85);
    color: #22222b;
    font-size: 15px;
    line-height: 20px;
    white-space: nowrap;
    cursor: grab;
    pointer-events: auto;
    touch-action: none;
  }
  .told {
    position: absolute;
    top: 8px;
    left: 8px;
    max-width: 90%;
    padding: 4px 10px;
    border-radius: 6px;
    background: rgba(20, 20, 28, 0.85);
    color: #fff;
    font-size: 16px;
  }
  .spoken {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 12px;
    padding: 10px 14px;
    border-radius: 8px;
    border: 2px solid rgba(100, 98, 252, 0.9);
    background: rgba(248, 248, 252, 0.96);
    color: #22222b;
    font-size: 20px;
    line-height: 26px;
    white-space: pre-wrap;
  }
  .spoken strong {
    display: block;
    color: #4543c9;
    font-size: 16px;
  }
  .spoken .taken {
    font-weight: 700;
  }

  .person {
    position: absolute;
    top: 0;
    left: 0;
    width: 32px;
    height: 32px;
    border-radius: 4px;
    cursor: pointer;
    pointer-events: auto;
    touch-action: none;
  }
  .person.scenery {
    pointer-events: none;
  }
  .person.picked {
    outline: 2px solid #8f8dff;
    background: rgba(100, 98, 252, 0.4);
  }
  .person .picture {
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    pointer-events: none;
  }
  .person .nobody {
    position: absolute;
    inset: 2px;
    border-radius: 14px;
    background: #2f7fd6;
    border: 2px solid #fff;
    box-sizing: border-box;
    color: #fff;
    font-size: 15px;
    line-height: 24px;
    text-align: center;
    pointer-events: none;
  }
  .person .name {
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    padding: 0 4px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    font-size: 11px;
    line-height: 15px;
    white-space: nowrap;
    pointer-events: none;
  }
  .person .bubble {
    position: absolute;
    bottom: 48px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 24px;
    line-height: 28px;
    pointer-events: none;
  }
  .person.ghost {
    opacity: 0.6;
    cursor: grab;
    outline: 2px dashed #ffc454;
  }

  svg {
    position: absolute;
    top: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
    pointer-events: none;
  }
  svg .way {
    fill: none;
    stroke: #ffc454;
    stroke-width: 5;
    stroke-linejoin: round;
    stroke-linecap: round;
    stroke-dasharray: 1 10;
  }
  svg .way.other {
    stroke: rgba(255, 255, 255, 0.75);
    stroke-width: 3;
  }
  svg .way.wrong {
    stroke: #ff8a3c;
  }
  svg .pull {
    fill: none;
    stroke: transparent;
    stroke-width: 26;
    pointer-events: stroke;
    cursor: grab;
  }
  .bend {
    position: absolute;
    top: 0;
    left: 0;
    width: 16px;
    height: 16px;
    margin: 8px;
    border-radius: 9px;
    border: 2px solid #22222b;
    box-sizing: border-box;
    background: #ffc454;
    cursor: grab;
    pointer-events: auto;
    touch-action: none;
  }
  && .start {
    position: absolute;
    top: 0;
    left: 0;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 0;
    background: transparent;
    pointer-events: auto;
  }
  .start::after {
    content: '';
    position: absolute;
    inset: 9px;
    border-radius: 8px;
    border: 2px solid #22222b;
    background: #b9b9c6;
  }
  .start.fine::after {
    background: #5fd38a;
  }
  .start.bad::after {
    inset: 7px;
    border-radius: 3px;
    background: #ff8a3c;
  }
  .start.current::after {
    /* seen around the player, who stands on it */
    inset: -4px;
    border-radius: 5px;
  }
  .seconds {
    position: absolute;
    top: 0;
    left: 0;
    padding: 0 5px;
    border-radius: 5px;
    background: rgba(34, 34, 43, 0.9);
    color: #ffc454;
    font-size: 12px;
    line-height: 17px;
    white-space: nowrap;
    pointer-events: none;
  }
  .target {
    position: absolute;
    top: 0;
    left: 0;
    width: 32px;
    height: 32px;
    box-sizing: border-box;
    border: 2px solid #ffc454;
    background: rgba(255, 196, 84, 0.35);
    pointer-events: none;
  }
  .spot {
    position: absolute;
    top: 0;
    left: 0;
    width: 32px;
    height: 32px;
    font-size: 18px;
    line-height: 32px;
    text-align: center;
    opacity: 0.75;
    pointer-events: none;
  }
`;
