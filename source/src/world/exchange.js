import { grant, items, stock, capacity, carriedWeight } from './pack.js';
import { sites } from './sites.js';

// Rotate local surpluses into imports from the next community once per shift.
export function offer(s, i) {
  const next = (i + 1) % sites.length;
  const market = s.orders[i];
  const pick = (id) => stock(id)[(s.day - 1) % stock(id).length];
  const give = pick(i),
    take = pick(next);
  const price = Math.max(1, Math.ceil(items[take].price / items[give].price));
  return {
    give,
    take,
    cost: Math.max(1, price - Number(market.total >= 3)),
    complete: market.day === s.day,
    total: market.total,
  };
}

export function barter(s, i) {
  const { give, take, cost, complete, total } = offer(s, i);
  if (complete) return 'The freight basket is empty. Rest for the next shift.';
  const bag = s.pack.items;
  if (bag[give].count < cost) return 'Gather ' + cost + ' ' + items[give].name + ' first.';
  if (
    bag[take].count >= bag[take].maxStack ||
    carriedWeight(s.pack) - cost * items[give].weight + items[take].weight > capacity(s.pack)
  )
    return 'Clear space for the import.';
  bag[give].count -= cost;
  grant(s.pack, { items: { [take]: 1 } });
  s.orders[i] = { total: total + 1, day: s.day };
  return (
    items[take].name + ' received.' + (total === 2 ? ' A second stall opens with cooperative rates.' : '')
  );
}

export function cargoOffer(s,i){
  const goods=stock(i);
  return s.job||{from:i,dest:(i+1+s.runs%4)%sites.length,item:goods[s.runs%goods.length]};
}
export function exchangeIssue(s,i){
  const {give,take,cost,complete}=offer(s,i);
  const bag=s.pack.items;
  if(complete)return 'Shift sold out · rest to restock';
  if(bag[give].count<cost)return 'Need '+(cost-bag[give].count)+' more '+items[give].name;
  if(bag[take].count>=bag[take].maxStack || carriedWeight(s.pack)-cost*items[give].weight+items[take].weight>capacity(s.pack))return 'Import will not fit';
  return '';
}
