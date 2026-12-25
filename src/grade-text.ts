import type { CourseGrade } from './grading';
import type { Grade } from './types';

export const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
export const percentText = (n: number) => `${number(n)}%`;

export function gradeText({ score, pointsPossible, hidden, text }: Grade): string | null {
  if (hidden) return 'Not posted yet';
  if (score === null) return text;
  const points = pointsPossible === null ? number(score) : `${number(score)} / ${number(pointsPossible)}`;
  const percent = pointsPossible ? percentText((score / pointsPossible) * 100) : null;
  return [text ? `${text} (${points})` : points, percent].filter(Boolean).join(' · ');
}

export const estimateText = ({ percent, letter }: Pick<CourseGrade, 'percent' | 'letter'>) =>
  percent === null ? 'No estimate yet' : [percentText(percent), letter].filter(Boolean).join(' · ');
