/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.demo.account;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;

import org.eclipse.jetty.ee11.webapp.WebAppContext;
import org.eclipse.jetty.session.ManagedSession;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.openqa.selenium.By;
import org.openqa.selenium.Cookie;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.OutputType;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.TakesScreenshot;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chromium.HasCdp;
import org.openqa.selenium.support.ui.WebDriverWait;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.SeleniumBrowser;

/**
 * The session guard of the demos in a browser: a page warns before its session ends in a modal
 * dialog with a count-down, whose button keeps the session; else the browser goes to the signed-out
 * page, which links to the sign-in page. Screenshots of the warning in a light and a dark browser
 * go to the folder of the system property {@code guard.screenshots}, when given.
 */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class SessionGuardBrowserTest extends JettyTestCase
{
	private static final String DIALOG = "dialog.antilia-session-guard";

	private WebAppContext web;

	private WebDriver driver;

	@Override
	protected void configure(WebAppContext web)
	{
		this.web = web;
	}

	@Override
	public void after() throws Exception
	{
		if (driver != null)
		{
			driver.quit();
		}
		super.after();
	}

	/** Gives the browser's session a timeout of {@code seconds}, as the server keeps it. */
	private void shorten(int seconds) throws Exception
	{
		Cookie cookie = driver.manage().getCookieNamed("JSESSIONID");
		assertNotNull(cookie, "a session");
		String id = web.getSessionHandler().getSessionIdManager().getId(cookie.getValue());
		ManagedSession session = web.getSessionHandler().getManagedSession(id);
		assertNotNull(session, "the session of the cookie");
		session.setMaxInactiveInterval(seconds);
	}

	private void screenshot(SeleniumBrowser browser, String name)
	{
		String folder = System.getProperty("guard.screenshots");
		if (folder == null)
		{
			return;
		}
		try
		{
			Path path = Path.of(folder, "session-guard-" + name + "-" +
				browser.name().toLowerCase(Locale.ROOT) + ".png");
			Files.createDirectories(path.getParent());
			Files.write(path, ((TakesScreenshot)driver).getScreenshotAs(OutputType.BYTES));
		}
		catch (IOException e)
		{
			throw new UncheckedIOException(e);
		}
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void warnsWithACountDownKeepsTheSessionAtItsButtonAndElseGoesToTheSignedOutPage(
		SeleniumBrowser browser) throws Exception
	{
		driver = browser.newDriver(1000, 700);
		WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(20), Duration.ofMillis(50));
		wait.ignoring(StaleElementReferenceException.class);
		JavascriptExecutor script = (JavascriptExecutor)driver;
		driver.get("http://localhost:" + localPort + "/buttons");
		wait.until(d -> d.manage().getCookieNamed("JSESSIONID") != null);
		Thread.sleep(1500);
		shorten(12);
		driver.navigate().refresh();
		wait.until(d -> Boolean.TRUE.equals(script.executeScript(
			"return document.querySelector(arguments[0])?.open === true", DIALOG)));
		assertEquals("antilia-session-guard-keep",
			script.executeScript("return document.activeElement.className"));
		assertTrue(((String)script.executeScript("return document.querySelector(" +
			"'.antilia-session-guard-count').textContent")).matches("0:0\\d"));
		if (driver instanceof HasCdp cdp)
		{
			for (String scheme : new String[] { "light", "dark" })
			{
				cdp.executeCdpCommand("Emulation.setEmulatedMedia", Map.of("features",
					java.util.List.of(Map.of("name", "prefers-color-scheme", "value", scheme))));
				screenshot(browser, scheme);
			}
		}
		else
		{
			screenshot(browser, "light");
		}

		driver.findElement(By.cssSelector(DIALOG + " button")).click();
		wait.until(d -> d.findElements(By.cssSelector(DIALOG)).isEmpty());

		wait.until(d -> d.getCurrentUrl().endsWith("/logged-out"));
		assertTrue(driver.findElements(By.cssSelector(DIALOG)).isEmpty());
		driver.findElement(By.linkText("Sign in again")).click();
		wait.until(d -> d.getCurrentUrl().contains("/sign-in"));
	}
}
