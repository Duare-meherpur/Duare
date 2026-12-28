-- DUARE নিরাপত্তা: পুরোনো orders টেবিলে বাইরে থেকে সরাসরি লেখা বন্ধ।
-- এখনকার সাইট এই টেবিল সরাসরি ব্যবহার করে না। বারবার চালালেও নিরাপদ।
drop policy if exists "public insert order" on public.orders;
drop policy if exists "public insert orders" on public.orders;

-- নতুন অর্ডারের নাম/ফোন/ঠিকানা পাবলিক notification সার্ভিসে পাঠানোর পুরোনো function ও তার trigger সরানো।
-- অর্ডার নেওয়া বা Telegram alert এতে বদলায় না।
drop function if exists public.duare_notify_new_order() cascade;
