import {useI18n} from './I18nProvider';
import {useDemoTicket} from './useDemoTicket';
import TicketDocumentButton from './TicketDocumentButton';

export default function DemoTicketPanel({eventId, orderId}: {eventId: string; orderId: string}) {
  const {locale} = useI18n();
  const controller = useDemoTicket(eventId, orderId, locale);
  return <TicketDocumentButton controller={controller}/>;
}
