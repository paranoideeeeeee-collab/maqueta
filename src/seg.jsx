import { motion } from 'motion/react';
import { spring } from './ui.jsx';
export const Seg = ({ id, value, options, onPick }) => <div className="seg">{options.map(([v, el, label]) => <button key={v} aria-label={label} title={label} className={v === value ? 'on' : ''} onClick={e => onPick(v, e)}>{v === value && <motion.i layoutId={'seg-' + id} transition={spring} />}<span>{el}</span></button>)}</div>;
