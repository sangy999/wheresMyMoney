import { BankInfo } from '../utils/bank';
import Tooltip from './Tooltip';

const MARK: Record<BankInfo['id'], string> = {
  swedbank: 'S',
  seb: 'SEB',
  luminor: 'L',
  revolut: 'R',
  citadele: 'C',
  siauliu: 'Š',
  unknown: '•',
};

export default function BankIcon({ bank }: { bank: BankInfo }) {
  return (
    <Tooltip text={bank.name}>
      <span
        className={`bank-icon bank-icon-${bank.id}`}
        aria-label={bank.name}
      >
        {MARK[bank.id]}
      </span>
    </Tooltip>
  );
}
