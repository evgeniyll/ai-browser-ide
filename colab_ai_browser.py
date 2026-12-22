# Colab/Kaggle ready: AI browser agent (no API key needed)
# Run in a notebook cell:
# !pip install -q selenium requests
# Then: !python colab_ai_browser.py

import json
import time
import requests
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.options import Options

GREXLABS_URL = "https://www.grexlabs.in/api/v1/chat/completions"

def ask_ai(task, page_text="", url=""):
    prompt = (
        "You control a web browser. Return ONLY one JSON object with an 'action' field. "
        "Allowed: navigate(url), search(query), click(selector), type(selector,text), scroll(y), wait(ms), done(message). "
        f"Task: {task}\nCurrent URL: {url}\nPage text: {page_text[:2000]}"
    )
    payload = {
        "model": "auto:free",
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": 300,
    }
    r = requests.post(GREXLABS_URL, json=payload, timeout=60)
    r.raise_for_status()
    content = r.json()["choices"][0]["message"]["content"]
    start = content.find("{")
    end = content.rfind("}")
    return json.loads(content[start:end + 1])

def make_driver():
    opts = Options()
    opts.add_argument("--headless=new")
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    return webdriver.Chrome(options=opts)

def run_task(task):
    driver = make_driver()
    driver.get("https://duckduckgo.com")
    for step in range(12):
        page_text = driver.find_element(By.TAG_NAME, "body").text[:2000]
        action = ask_ai(task, page_text, driver.current_url)
        print("Step", step + 1, action)
        a = action.get("action")
        if a == "done":
            print("Done:", action.get("message"))
            break
        if a == "navigate":
            driver.get(action["url"])
        elif a == "search":
            driver.get("https://duckduckgo.com/?q=" + requests.utils.quote(action["query"]))
        elif a == "click":
            try:
                driver.find_element(By.CSS_SELECTOR, action["selector"]).click()
            except Exception as e:
                print("click failed:", e)
        elif a == "type":
            try:
                el = driver.find_element(By.CSS_SELECTOR, action["selector"])
                el.clear()
                el.send_keys(action.get("text", ""))
            except Exception as e:
                print("type failed:", e)
        elif a == "scroll":
            driver.execute_script(f"window.scrollBy(0, {int(action.get('y', 500))});")
        elif a == "wait":
            time.sleep(action.get("ms", 500) / 1000)
        elif a == "back":
            driver.back()
        elif a == "forward":
            driver.forward()
        elif a == "reload":
            driver.refresh()
        time.sleep(1)
    print("Final URL:", driver.current_url)
    driver.quit()

if __name__ == "__main__":
    task = input("Enter task: ")
    run_task(task)