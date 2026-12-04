import type {ReactNode} from 'react';
import './seatPurchaseBar.css';

type Props={priceLabel:string;price:string;children:ReactNode};

export default function SeatPurchaseBar({priceLabel,price,children}:Props){
 return <div className="seat-purchase-bar">
  <div className="seat-purchase-price"><span>{priceLabel}</span><strong>{price}</strong></div>
  <div className="seat-purchase-action">{children}</div>
 </div>;
}
