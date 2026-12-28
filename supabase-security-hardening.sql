-- DUARE নিরাপত্তা: পুরোনো orders টেবিলে বাইরে থেকে সরাসরি লেখা বন্ধ।
-- এখনকার সাইট এই টেবিল সরাসরি ব্যবহার করে না। বারবার চালালেও নিরাপদ।
drop policy if exists "public insert order" on public.orders;
drop policy if exists "public insert orders" on public.orders;
