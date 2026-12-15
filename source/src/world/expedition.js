import {newSociety, validSociety, advanceIndustry, landedCargo, millAction} from './society.js';
import {relay,callCar,validSurvey,wind,inspect} from './survey.js';
import {createPresentationKit} from 'nexusengine/domains/presentation';
import {createAudioKit} from 'nexusengine/domains/presentation/audio';
import { barter, cargoOffer, offer } from './exchange.js';
import { contribute, reward, ticket } from './commons.js';
import { createDataKit } from 'nexusengine/domains/runtime/data';
import { createEngine, defineResource } from 'nexusengine';
import { defineDomainServiceKit } from 'nexusengine/domain-service-kit';
import { createPersistenceKit } from 'nexusengine/domains/runtime/persistence';
import { sites, bridges, nearest, onDeck, repairWalk } from './sites.js';
import { newPack, transact, grant, bonuses, items, transfer, unload } from './pack.js';
import { resident, talk } from './people.js';
import { newCampaign, resolve, available, quests } from './campaign.js';
import { spawn, fly } from './flight.js';
import { validateRoutes } from './cohesion.js';

const Expedition = defineResource('atc.common-lift');
export const slot = 'atc-lift-v1';
export const fresh = () => ({
  version: 1,
  p: spawn(sites[0]),
  pack: newPack(),
  campaign: newCampaign(),
  seen: [0],
  met: {},
  society: newSociety(),
  runs: 0,
  job: null,
  phase: 0,
  facing: 0,
  day: 1,
  works: [],
  orders: sites.map(() => ({ day: 0, total: 0 })),
  flightTime: 0,
  firstFlight: false, records: [], relays: [],
  knot:false, receipts:[],
});
export function valid(s) {
  return (
    s?.version === 1 && validSurvey(s) &&
    Number.isSafeInteger(s.day) &&
    s.day > 0 && validSociety(s.society, s.day) &&
    (s.orders === undefined ||
      (Array.isArray(s.orders) &&
        s.orders.length === sites.length &&
        sites.every(({ id }) => {
          const order = s.orders[id];
          return (
            Number.isSafeInteger(order?.day) &&
            order.day >= 0 &&
            order.day <= s.day &&
            Number.isSafeInteger(order.total) &&
            order.total >= 0 &&
            order.total <= order.day
          );
        }))) &&
    (!s.job || (sites[s.job.from] && sites[s.job.dest] && Object.hasOwn(items,s.job.item) && [undefined,'line','sling'].includes(s.job.mode))) &&
    (s.pack?.strapped||0)===(s.job?.mode==='sling'?4+items[s.job.item].weight:0) &&
    (s.receipts===undefined||Array.isArray(s.receipts)&&s.receipts.every(r=>typeof r==='string')) &&
    sites[s.p?.respawn] &&
    [s.p.x, s.p.y, s.p.z].every(Number.isFinite) &&
    Array.isArray(s.seen) &&
    s.seen.every((i) => sites[i]) &&
    Array.isArray(s.pack?.skills) &&
    Number.isInteger(s.pack.level) &&
    Number.isFinite(s.pack.coins) &&
    Object.keys(items).every(
      (i) => Number.isSafeInteger(s.pack.items?.[i]?.count) && s.pack.items[i].count >= 0,
    ) &&
    Array.isArray(s.campaign?.done) &&
    s.campaign.done.every((id, i) => quests[i]?.id === id) &&
    [null, 'commons', 'charter'].includes(s.campaign.ending) &&
    typeof s.met === 'object' &&
    s.met !== null
  );
}
export function createExpedition(payload) {
  validateRoutes(sites, bridges);
  const engine = createEngine({ driveSequenceNodesWithTick: false });
  engine.installKit(createDataKit());
  engine.installKit(createPresentationKit());
  engine.installKit(createAudioKit());
  engine.n.audio.setDescriptor('cues','lift',{
    boot:[112],rope:[208,175],land:[156,415],exchange:[659,988],rescue:[523,392,523],freight:[392,587,784]
  });
  engine.installKit(createPersistenceKit({ descriptors: { saveSlots: {} } }));
  engine.installKit(
    defineDomainServiceKit({
      id: 'atc-common-lift-kit',
      domain: 'product',
      domainPath: 'n:product:common-lift',
      apiName: 'commonLift',
      stability: 'game-owned',
      version: '1.0.0',
      provides: ['product:common-lift'],
      services: ['expedition', 'traversal', 'progression'],
      resources: { Expedition },
      initWorld({ world }) {
        world.setResource(Expedition, valid(payload) ? { ...fresh(), ...structuredClone(payload) } : fresh());
      },
      createApi({ world }) {
        const read = () => world.getResource(Expedition);
        return {
          read,
          cues:()=>engine.n.audio.getDescriptors("cues").lift,
          reset() {
            world.setResource(Expedition, fresh());
          },
          step(input, dt) {
            let s = read(),
              p = s.p,
              b = bonuses(s.pack);
            if (input.run) b.speed *= 1.6;
            if (s.works.includes(3)) b.glide *= 1.15;
            const old = p.y;
            if(s.car)return wind(s,dt);
            if (s.job && s.job.mode !== 'line' && (s.job.mode === 'sling' || s.pack.items[s.job.item].count))
              b.load = s.job.mode === 'sling' ? 1 : .5;
            fly(p, input, dt, sites, bridges, b);
            if(p.x<-53){const note=relay(s);if(note)return note;}
            if (p.y > 175) {
              p.y = 175;
              p.vy = 0;
            }
            if (p.y > old + 10) {
              s.pack.health = Math.max(1, s.pack.health - 12);
              return 'Rescued · '+sites[p.respawn].name+' · cargo safe';
            }
            if(!s.knot && p.grounded && p.x < -21.5 && repairWalk(sites[0],p.x,p.z)===p.y){
              s.knot=true;
              return 'Repair knot found · follow the lamps east';
            }
            if (input.dx || input.dz) {
              s.phase = (s.phase + dt * (input.run ? 13 : 8)) % (2 * Math.PI);
              s.facing = Math.atan2(-(input.dx||0), -(input.dz||0));
            } else s.phase = 0;
            if (p.gliding) {
              s.flightTime += dt;
              if (!s.firstFlight && s.flightTime >= 1) {
                s.firstFlight = true;
                grant(s.pack, { xp: 40 });
                return 'First flight · +40 XP';
              }
            }
            const town = nearest(p);
            if (onDeck(p, town) && p.grounded && !s.seen.includes(town.id)) {
              s.seen.push(town.id);
              grant(s.pack, { xp: 35 });
              return town.name + ' discovered · +35 XP';
            }
          },
          act(verb, id, choice = 0) {
            const s = read(),
              town = nearest(s.p),
              i = town.id;
            if(verb==='survey')return callCar(s,Number(id));
            if(verb==='read')return inspect(s);
            if(verb==='rescue')delete s.car;
            else if(s.car)return 'Wait for the lift.';
            if(verb==='dismiss'){s.receipts.shift();return 'Receipt filed.'}
            if (verb === 'rescue') {
              s.p = spawn(sites[s.p.respawn]);
              return 'Back on the last safe deck.';
            }
            if (!onDeck(s.p, town) && !['use', 'equip', 'unequip', 'drop', 'learn'].includes(verb))
              return 'Land on a settlement deck first.';
            if(verb==='sling'||verb==='line')return transfer(s,verb,i);
            if(verb==='unload')return unload(s,i);
            if (['supply','wholesale','sponsor'].includes(verb)) return millAction(s, i, verb, id);
            if (verb === 'exchange'){
              const t=offer(s,i),msg=barter(s,i);
              if(s.orders[i].total!==t.total)s.receipts.push(town.name+' · '+t.cost+' '+items[t.give].name+' → 1 '+items[t.take].name);
              return msg;
            }
            if (verb === 'ride') {
              const dest = Number(id);
              if (!sites[dest] || dest === i) return 'Select another station.';
              const fare = ticket(s, i, dest);
              if (s.pack.coins < fare) return 'Short on fare. Walk the bridge or sell supplies.';
              s.pack.coins -= fare;
              s.p = spawn(sites[dest]);
              s.facing = 0;
              if (!s.seen.includes(dest)) {
                s.seen.push(dest);
                grant(s.pack, { xp: 35 });
              }
              return sites[dest].name + ' · ' + (fare ? fare + ' coins' : 'Free passage');
            }
            if (verb === 'build') {
              const previous = s.works.length,
                msg = contribute(s, i);
              if (previous !== s.works.length) grant(s.pack, { xp: 100 });
              return msg;
            }
            if (verb === 'rest') {
              if (s.works.includes(1)) grant(s.pack, { items: { fruit: 1 } });
              s.day++;
              advanceIndustry(s);
              s.pack.health = s.pack.maxHealth;
              return 'Dawn · the next shift has arrived.';
            }
            if (verb === 'talk') {
              const who = resident(i, Number(id)),
                visits = s.met[who.id] || 0;
              s.met[who.id] = visits + 1;
              if (!visits) grant(s.pack, { xp: 6 });
              return talk(who, visits)+(s.knot&&i===0?' That double knot? We tie one each time we save a lost basket. The new roof will keep the rope dry.':'');
            }
            if (verb === 'quest') {
              if (s.campaign.done.includes(id)) return 'This part of the hearing is already recorded.';
              const q = available(s.campaign).find((q) => q.id === id);
              if (!q || q.site !== i) return 'Meet the crew on their own deck.';
              return resolve(s.campaign, s.pack, id, choice).message;
            }
            if (verb === 'cargo') {
              if(id && id!==String(s.runs)+(s.job?'in':'out'))return 'Order already changed.';
              if (s.job) {
                if (s.job.dest !== i) return 'Deliver to ' + sites[s.job.dest].name + '.';
                if (!s.job.mode && s.pack.items[s.job.item].count < 1)
                  return 'Bring ' + items[s.job.item].name + ' from ' + sites[s.job.from].name;
                const order=s.job;
                landedCargo(s, i, order.item);
                if(!order.mode)s.pack.items[order.item].count--;
                delete s.pack.strapped;
                s.job = null;
                const coins = reward(s);
                s.runs++;
                s.receipts.unshift('1 '+items[order.item].name+' · '+sites[order.from].name+' → '+town.name+' · +'+coins+' coins · +55 XP');
                grant(s.pack, { xp: 55, coins });
                return 'Consignment delivered · +55 XP · +' + coins + ' coins';
              }
              s.job=cargoOffer(s,i);
              return 'Collect ' + items[s.job.item].name + ' here and carry it to ' + sites[s.job.dest].name;
            }
            if (verb === 'cancel') {
              if(s.job?.mode){const msg=unload(s,i);if(s.job.mode)return msg;}
              s.job = null;
              return 'Consignment released.';
            }
            return transact(s.pack, verb, id, i).message;
          },
          save() {
            const snapshot = structuredClone(read());
            engine.n.persistence.setDescriptor('saveSlots', slot, { id: slot, payload: snapshot });
            return snapshot;
          },
        };
      },
    }),
  );
  return engine.n.commonLift;
}
