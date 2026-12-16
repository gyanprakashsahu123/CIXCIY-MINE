-- Run once in Supabase > SQL Editor (after schema.sql and seed_levels.sql).
-- 1) A level drop or wallet disconnect no longer cuts already mined coins.
create or replace function unclaimed(p profiles) returns numeric language sql stable as $$
  select least(p.mining_pending + extract(epoch from now() - p.mining_since)/3600 * rate_hr(p.onchain_balance),
               greatest(p.mining_pending, cfg('max_mining_hours') * rate_hr(p.onchain_balance))) $$;

-- 2) Join tasks, 200 CIXC each. The bot must be admin in all three chats.
insert into tasks(id,title,reward,icon,kind,target,url,active,sort) values
 ('join_group','Join CIXCIY support group',200,'crew','telegram','@cixciy_group','https://t.me/cixciy_group',true,1),
 ('join_channel','Join CIXCIY news channel',200,'tg','telegram','@cixciy_news','https://t.me/cixciy_news',true,2),
 ('join_payout','Join CIXCIY payout channel',200,'wallet','telegram','@cixciy_withdrawals','https://t.me/cixciy_withdrawals',true,3)
on conflict (id) do update set title=excluded.title, reward=excluded.reward, icon=excluded.icon,
  kind=excluded.kind, target=excluded.target, url=excluded.url, active=true, sort=excluded.sort;
