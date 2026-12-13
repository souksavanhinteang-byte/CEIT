globalThis.ceitAuthReady = (async function () {
  const form = document.querySelector('#account');
  const msg = document.querySelector('#msg');
  const login = new URL('auth.html', location.href).href;
  const recovery = location.hash.includes('type=recovery');
  const protectedPage = !form;
  let authTimer;
  function showAuthError(text) {
    if (!protectedPage) return;
    clearTimeout(authTimer);
    document.body.classList.remove('auth-pending');
    document.body.classList.add('auth-failed');
    const status = document.querySelector('#auth-status');
    if (status) status.textContent = text;
  }
  if (protectedPage) {
    authTimer = setTimeout(() => showAuthError('Шалгалт удаж байна. Дахин ачаална уу эсвэл нэвтрэх хуудас руу буцна уу.'), 12000);
  }
  try {
    const client = supabase.createClient('https://oafbtqjlluqqivioethh.supabase.co', 'sb_publishable_JkCXduGfFu4Q3xWd6_jqig_hBNJCTN8');
    const auth = client.auth;
    if (!form) {
      if (recovery) return location.replace(login + '?reset');
      // ຢືນຢັນ session ກັບ Supabase ກ່ອນສະແດງໜ້າທີ່ປົກປ້ອງ.
      const {data:{user}, error:userError} = await auth.getUser();
      if (userError) { showAuthError('Supabase session шалгаж чадсангүй. Дахин ачаална уу.'); return; }
      if (!user) return location.replace(login);
      const {data,error} = await client.from('user_roles').select('role').eq('user_id',user.id).single();
      if (error || !data) { showAuthError('Таны эрхийг шалгаж чадсангүй. Нэвтрэх хуудас руу буцна уу.'); return; }
      const roleName = String(data.role).toLowerCase();
      if (location.pathname.endsWith('/admin.html') && !['owner', 'admin'].includes(roleName)) {
        return location.replace(new URL('index.html', location.href).href);
      }
      globalThis.ceitUser = user.id;
      globalThis.ceitRole = roleName;
      globalThis.ceitSupabase = client;
      const role = document.querySelector('#role');
      if (role) role.textContent = roleName;
      document.querySelectorAll('[data-admin-only]').forEach(element => {
        element.hidden = !['owner', 'admin'].includes(roleName);
      });
      document.querySelectorAll('[data-owner-only]').forEach(element => {
        element.hidden = roleName !== 'owner';
      });
      const logout = document.querySelector('#logout');
      if (logout) logout.onclick = async () => {
        const result = await auth.signOut({scope:'local'});
        if (result.error) alert('ອອກຈາກລະບົບບໍ່ສຳເລັດ');
        else { globalThis.ceitSync?.stop(); location.replace(login); }
      };
      auth.onAuthStateChange((event,session) => {
        if (event !== 'INITIAL_SESSION' && session?.user.id !== user.id) {
          globalThis.ceitSync?.stop();
          location.replace(login);
        }
      });
      window.addEventListener('pageshow', async e => {
        if (!e.persisted) return;
        const { data } = await auth.getSession();
        if (data.session?.user.id !== user.id) {
          globalThis.ceitSync?.stop();
          location.replace(login);
        }
      });
      clearTimeout(authTimer);
      document.body.classList.remove('auth-pending', 'auth-failed');
      return;
    }
    const params = new URLSearchParams(location.search);
    const mode = recovery || params.has('reset') ? 'reset' : params.has('register') ? 'register' : params.has('forgot') ? 'forgot' : 'login';
    const email = form.querySelector('#email');
    const password = form.querySelector('#password');
    const button = form.querySelector('button');
    const labels = {login:'ເຂົ້າລະບົບ',register:'ສະໝັກບັນຊີ',forgot:'ສົ່ງລິ້ງກູ້ລະຫັດ',reset:'ຕັ້ງລະຫັດໃໝ່'};
    document.querySelector('#heading').textContent = button.textContent = labels[mode];
    for (const input of [email,password]) {
      input.disabled = input.parentElement.hidden = input === email ? mode === 'reset' : mode === 'forgot';
    }
    if (['reset','register'].includes(mode)) {
      password.minLength = 8;
      password.autocomplete = 'new-password';
      document.querySelector('#hint').textContent = 'ໃຊ້ລະຫັດຜ່ານຢ່າງໜ້ອຍ 8 ຕົວອັກສອນ';
    }
    const {data:{session}} = await auth.getSession();
    if (mode === 'reset' && !session) {
      msg.textContent = 'ລິ້ງໝົດອາຍຸ ກະລຸນາຂໍລິ້ງໃໝ່';
      return;
    }
    msg.textContent = params.has('denied') ? 'ກວດສິດບໍ່ສຳເລັດ ກະລຸນາຕິດຕໍ່ຄະນະຫ້ອງ' : '';
    form.hidden = button.disabled = false;
    form.onsubmit = async e => {
      e.preventDefault();
      button.disabled = true;
      msg.textContent = 'ກຳລັງດຳເນີນການ…';
      const credentials = {email:email.value.trim(),password:password.value};
      try {
        const actions = {
          login:()=>auth.signInWithPassword(credentials),
          register:()=>auth.signUp({...credentials,options:{emailRedirectTo:new URL('index.html',login).href}}),
          forgot:()=>auth.resetPasswordForEmail(credentials.email,{redirectTo:login+'?reset'}),
          reset:()=>auth.updateUser({password:password.value})
        };
        const {error,data} = await actions[mode]();
        if (error) throw error;
        if (mode === 'login' || data?.session) return location.replace('index.html');
        if (mode === 'reset') {
          await auth.signOut({scope:'local'});
          return location.replace(login);
        }
        form.hidden = true;
        msg.style.color = '#176041';
        msg.textContent = 'ຖ້າອີເມວມີສິດ ກະລຸນາກວດກ່ອງຈົດໝາຍ ແລະ Spam';
      } catch {
        msg.textContent = mode === 'login' ? 'ກວດອີເມວ, ລະຫັດຜ່ານ ແລະ ການຢືນຢັນອີເມວ' : 'ບໍ່ສຳເລັດ ກະລຸນາກວດຂໍ້ມູນ ຫຼື ຕິດຕໍ່ຄະນະຫ້ອງ';
      } finally { button.disabled = false; }
    };
  } catch {
    if (protectedPage) { showAuthError('Холболт эсвэл эрх шалгах явцад алдаа гарлаа. Нэвтрэх хуудас руу буцна уу.'); return; }
    msg.textContent = 'ເຊື່ອມຕໍ່ບໍ່ໄດ້ ກະລຸນາໂຫຼດໜ້າໃໝ່';
  }
})();
