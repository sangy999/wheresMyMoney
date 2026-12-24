import { BankInfo } from '../utils/bank';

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
    <span
      className={`bank-icon bank-icon-${bank.id}`}
      title={bank.name}
      aria-label={bank.name}
    >
      {MARK[bank.id]}
    </span>
  );
}
