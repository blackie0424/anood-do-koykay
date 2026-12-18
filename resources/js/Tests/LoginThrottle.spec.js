import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const post = vi.fn()
let errors = {}
let form

vi.mock('@inertiajs/vue3', () => ({
    useForm: () => {
        form = reactive({ email: '', password: '', errors, processing: false, post })
        return form
    },
}))

import Login from '../Pages/Auth/Login.vue'

describe('Auth/Login 限流提示', () => {
    beforeEach(() => {
        post.mockClear()
        errors = {}
    })

    it('email 欄位錯誤（含「操作太頻繁」）以 role=alert 報讀，且不搬動焦點', () => {
        errors = { email: '操作太頻繁，請稍後再試' }
        const wrapper = mount(Login, { attachTo: document.body })
        const input = wrapper.find('input[type="email"]').element
        input.focus()

        const alert = wrapper.find('[role="alert"]')
        expect(alert.text()).toBe('操作太頻繁，請稍後再試')
        expect(document.activeElement).toBe(input)
        wrapper.unmount()
    })

    it('Enter（form submit）與點按鈕都會送出 /login', async () => {
        const wrapper = mount(Login, { attachTo: document.body })
        await wrapper.find('input[type="email"]').setValue('a@example.com')
        await wrapper.find('input[type="password"]').setValue('secret123')

        await wrapper.find('form').trigger('submit')
        wrapper.find('button[type="submit"]').element.click()

        expect(post).toHaveBeenCalledTimes(2)
        expect(post).toHaveBeenCalledWith('/login')
        wrapper.unmount()
    })

    // 送出（Enter 或點按鈕）→ 伺服器回 429 導回、email 欄位錯誤出現 → 焦點仍在原本送出的元素
    it.each([
        ['Enter（焦點在密碼欄）', (w) => w.find('input[type="password"]'), (w) => w.find('form').trigger('submit')],
        ['點按鈕（焦點在送出鈕）', (w) => w.find('button[type="submit"]'), (w) => { w.find('button[type="submit"]').element.click() }],
    ])('%s：429 錯誤出現後焦點維持在送出元素', async (_name, focusTarget, submit) => {
        post.mockImplementation(() => { form.errors = { email: '操作太頻繁，請稍後再試' } })
        const wrapper = mount(Login, { attachTo: document.body })
        await wrapper.find('input[type="email"]').setValue('a@example.com')
        await wrapper.find('input[type="password"]').setValue('secret123')
        const el = focusTarget(wrapper).element
        el.focus()

        await submit(wrapper)
        await wrapper.vm.$nextTick()

        expect(wrapper.find('[role="alert"]').text()).toBe('操作太頻繁，請稍後再試')
        expect(document.activeElement).toBe(el)
        wrapper.unmount()
    })
})
