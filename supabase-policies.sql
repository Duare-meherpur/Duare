-- DUARE — RLS রেফারেন্স (আপনি ইতিমধ্যে তৈরি করেছেন — শুধু মিলিয়ে নিন, না থাকলে চালান)
-- ক্যাটালগ: সবাই পড়তে পারে, লিখতে পারে শুধু authenticated
-- shop_orders: anon সরাসরি insert/select করতে পারবে না; insert শুধু RPC place_order দিয়ে;
--   পড়া/স্ট্যাটাস বদল শুধু authenticated (অ্যাডমিন)
alter table categories enable row level security;
alter table products enable row level security;
alter table app_settings enable row level security;
alter table shop_orders enable row level security;
-- (নিচের policy নামগুলো আগে থেকে থাকলে drop করে আবার তৈরি করুন)
