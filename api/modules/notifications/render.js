/**
 * The words of a notification (PLAN §4.6), made when it is shown: the row keeps ids and numbers only, so a changed
 * title or a deleted listing never leaves an old text behind. Distances as people read them («800 м», «2.3 км»).
 */
const distanceText = (m) => {
  if (m === null || m === undefined) return '';
  if (m < 500) return '< 500 м';
  if (m < 1000) return `${Math.round(m / 100) * 100} м`;
  if (m < 10000) return `${(m / 1000).toFixed(1).replace(/\.0$/, '')} км`;
  return `${Math.round(m / 1000)} км`;
};

const money = (n) => `${String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}₮`;

/** An offer step, as its reader hears it (PLAN §4.6: «Таны зард 120 000₮ санал ирлээ»). */
const offerTitle = (d) => {
  switch (d.step) {
    case 'received':
      if (d.kind === 'price') return `Таны зард ${money(d.amount)} санал ирлээ`;
      return d.kind === 'free' ? 'Таны зарыг авах хүсэлт ирлээ' : 'Таны зард солих санал ирлээ';
    case 'countered': return d.kind === 'price' ? `Өөр санал ирлээ: ${money(d.amount)}` : 'Өөр санал ирлээ';
    case 'accepted': return 'Тохирлоо! Уулзаж солилцоорой';
    case 'declined': return 'Санал тань татгалзагдлаа';
    case 'cancelled': return 'Санал цуцлагдлаа';
    case 'confirmed': return 'Нөгөө тал солилцоо болсныг баталлаа';
    case 'completed': return 'Солилцоо дууслаа';
    case 'expired': return 'Саналын хугацаа дууслаа';
    case 'closed': return 'Бараа өөр хүнд очсон';
    default: return 'Санал';
  }
};

const WAY_WORD = { swap: 'солино', swap_sale: 'солино, зарна', sale: 'зарна', offers: 'үнэ санал болгоно', free: 'үнэгүй' };

/** { title, body, link } for a notification row (type, data). */
const render = ({ type, data }) => {
  const d = data || {};
  switch (type) {
    case 'match_mutual':
      return { title: 'Таарлаа! Хоёулаа солих боломжтой', body: d.title || '', link: `/item/${d.listingId}` };
    case 'match_want': {
      const where = distanceText(d.distanceM);
      const way = WAY_WORD[d.way] || '';
      return { title: [where, d.title].filter(Boolean).join(': '), body: way ? `Хэрэгтэй зүйл тань гарлаа · ${way}` : 'Хэрэгтэй зүйл тань гарлаа', link: `/item/${d.listingId}` };
    }
    case 'nearby_digest':
      return { title: `${d.label ? `${d.label}: ` : ''}ойролцоо ${d.count} шинэ зар`, body: d.wanted ? `Үүнээс ${d.wanted} нь хэрэгтэй зүйлтэй тань таарна` : '', link: '/' };
    case 'offer':
      return { title: offerTitle(d), body: d.title || '', link: `/offers/${d.offerId}` };
    case 'message':
      return { title: d.from ? `${d.from}: ${d.preview || ''}` : d.preview || 'Шинэ мессеж', body: '', link: `/chat/${d.conversationId}` };
    case 'review':
      return { title: `Танд үнэлгээ ирлээ: ${'★'.repeat(d.rating || 0)}`, body: d.from || '', link: `/u/${d.userId}` };
    case 'moderation':
      return { title: 'Таны зарыг дүрэм зөрчсөн тул хаслаа', body: d.title || '', link: '/me/listings' };
    case 'report':
      return { title: 'Таны гомдлыг шийдвэрлэлээ', body: 'Мэдэгдсэнд баярлалаа', link: '/' };
    case 'deal':
      return { title: 'Солилцоо болсон уу?', body: d.title ? `${d.title} · болсон бол «Болсон» дарна уу` : 'Болсон бол «Болсон» дарна уу', link: `/offers/${d.offerId}` };
    default:
      return { title: 'Шинэ мэдэгдэл', body: '', link: '/' };
  }
};

module.exports = { render, distanceText, money };
