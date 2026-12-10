const form=document.querySelector('#login-form');
const password=document.querySelector('#password');
const toggle=document.querySelector('#toggle');
const submit=document.querySelector('#submit');
const message=document.querySelector('#message');
toggle.addEventListener('click',()=>{const show=password.type==='password';password.type=show?'text':'password';toggle.textContent=show?'Hide':'Show';toggle.setAttribute('aria-label',show?'Hide password':'Show password');toggle.setAttribute('aria-pressed',String(show));});
form.addEventListener('submit',async event=>{
 event.preventDefault();submit.disabled=true;submit.textContent='Opening the studio…';message.textContent='';
 try{const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.value})});password.value='';
 if(response.ok){location.replace('/calculator');return;}
 if(response.status===429)throw new Error('Too many attempts. Please wait three minutes before trying again.');
 const data=await response.json();throw new Error(data.message||'Unable to sign in. Please try again.');
 }catch(error){message.textContent=error instanceof Error?error.message:'Unable to sign in. Please try again.';}
 finally{submit.disabled=false;submit.textContent='Enter Pricing Studio';}
});
