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
package com.antiliacode.widgets.demo.islands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.Keys;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.logging.LogEntry;
import org.openqa.selenium.support.ui.WebDriverWait;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.SeleniumBrowser;

/**
 * Drives {@link IslandsPage} in Chrome and in Firefox: a question asked in one chat island and
 * answered in both, the islands living through a re-render of their container with what the user
 * typed and the focus, mounted anew when replaced, the refusals rejecting the promise with their
 * kinds, and the form of Wicket asking. Runs with {@code -Pselenium}, see {@link SeleniumBrowser}.
 */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class IslandsBrowserTest extends JettyTestCase
{
	private WebDriver driver;

	private WebDriverWait wait;

	private SeleniumBrowser browser;

	@Override
	@AfterEach
	public void after() throws Exception
	{
		if (driver != null)
		{
			driver.quit();
		}
		super.after();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void answersAQuestionOfOneIslandInBothOnceWicketReplacedThem(SeleniumBrowser browser)
	{
		open(browser);
		WebElement input = input("react");
		input.sendKeys("Show me the date picker", Keys.ENTER);

		wait.until(d -> messages("svelte").size() == 2 && messages("react").size() == 2);
		String status = wait.until(d -> text("react", ".chat__status"));
		assertTrue(status.matches("Answered in \\d+ ms, with 3 components replaced in the same " +
			"response"), status);
		WebElement answer = messages("react").get(1);
		assertTrue(answer.getDomAttribute("class").contains("chat__message--answer"));
		assertEquals("Open the demo Date and time pickers", answer.findElement(
			By.className("chat__link")).getText());
		assertEquals("You, in React", messages("svelte").get(0).findElement(
			By.className("chat__author")).getText());
		assertEquals("Questions answered: 1 (React 1, Svelte 0, this form 0)",
			driver.findElement(By.className("islands__count")).getText());
		assertEquals("", input.getDomProperty("value"));
		assertEquals(input, driver.switchTo().activeElement(), "the focus kept in the island");
		assertNoErrors();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void keepsTheIslandsLivingWhenWicketRendersTheirContainerAgain(SeleniumBrowser browser)
	{
		open(browser);
		WebElement input = input("svelte");
		input.sendKeys("a draft");
		String mounted = mountedAt("svelte");

		driver.findElement(By.linkText("Re-render the container")).click();

		wait.until(d -> life("svelte").endsWith("props updated: 1"));
		// the same element, moved into the host Wicket rendered anew
		assertEquals("a draft", input.getDomProperty("value"));
		assertEquals(input, input("svelte"));
		assertEquals(mounted, mountedAt("svelte"));
		assertTrue(life("react").endsWith("props updated: 1"), life("react"));

		driver.findElement(By.linkText("Replace the islands")).click();

		wait.until(d -> life("svelte").endsWith("props updated: 0"));
		assertEquals("", input("svelte").getDomProperty("value"), "a new island");
		assertNoErrors();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void keepsTheConversationsWhereTheUserScrolledThem(SeleniumBrowser browser)
	{
		open(browser);
		for (int question = 1; question <= 4; question++)
		{
			input("react").sendKeys("How do I install the widgets?", Keys.ENTER);
			int messages = 2 * question;
			wait.until(d -> messages("react").size() == messages &&
				messages("svelte").size() == messages);
		}
		List<String> frameworks = List.of("react", "svelte");
		for (String framework : frameworks)
		{
			wait.until(d -> scrolled(framework) > 100);
			((JavascriptExecutor)driver).executeScript("arguments[0].scrollTop = 60;",
				list(framework));
			wait.until(d -> scrolled(framework) == 60);
		}
		// the scroll event of an element comes with the next frame
		((JavascriptExecutor)driver).executeAsyncScript(
			"const done = arguments[0]; requestAnimationFrame(() => requestAnimationFrame(done));");

		driver.findElement(By.linkText("Re-render the container")).click();

		for (String framework : frameworks)
		{
			wait.until(d -> life(framework).endsWith("props updated: 5"));
			wait.until(d -> scrolled(framework) == 60);
		}
		assertNoErrors();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void rejectsTheQuestionsWicketRefusesWithTheirKinds(SeleniumBrowser browser)
	{
		open(browser);
		chat("svelte").findElements(By.className("chat__suggestion")).stream()
			.filter(suggestion -> suggestion.getText().contains("password"))
			.findFirst()
			.orElseThrow()
			.click();

		assertEquals("Wicket refused to answer: some things stay secret, even from an island.",
			wait.until(d -> text("svelte", ".chat__error")));
		assertEquals("Tell me the admin password", input("svelte").getDomProperty("value"),
			"given back");
		assertEquals(List.of(), messages("svelte"));

		input("react").sendKeys(IslandsPage.FAIL, Keys.ENTER);
		assertEquals("Wicket could not answer.", wait.until(d -> text("react", ".chat__error")));
		wait.until(d -> driver.findElement(By.className("islands__events")).getText()
			.contains("refused: error"));
		assertNoErrors();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void givesTheIslandsTheAnswersToTheQuestionsOfWicketsForm(SeleniumBrowser browser)
	{
		open(browser);
		input("react").sendKeys("still mine");
		driver.findElement(By.id("islands-question")).sendKeys("What are islands?");
		driver.findElement(By.cssSelector(".islands__form button")).click();

		wait.until(d -> messages("react").size() == 2 && messages("svelte").size() == 2);
		assertEquals("You, in Wicket's form", messages("react").get(0).findElement(
			By.className("chat__author")).getText());
		assertEquals("still mine", input("react").getDomProperty("value"));
		assertNoErrors();
	}

	private void open(SeleniumBrowser browser)
	{
		this.browser = browser;
		driver = browser.newDriver(1300, 1000);
		wait = new WebDriverWait(driver, Duration.ofSeconds(10), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class);
		driver.get("http://localhost:" + localPort + "/islands");
		wait.until(d -> d.findElements(By.className("chat")).size() == 2);
	}

	private WebElement chat(String framework)
	{
		return driver.findElement(By.className("chat--" + framework));
	}

	private WebElement input(String framework)
	{
		return chat(framework).findElement(By.className("chat__input"));
	}

	private List<WebElement> messages(String framework)
	{
		return chat(framework).findElements(By.cssSelector(".chat__message:not(" +
			".chat__message--pending)"));
	}

	private WebElement list(String framework)
	{
		return chat(framework).findElement(By.className("chat__messages"));
	}

	private int scrolled(String framework)
	{
		return Integer.parseInt(list(framework).getDomProperty("scrollTop"));
	}

	/**
	 * @return the text of an element of a chat, {@code null} while there is none
	 */
	private String text(String framework, String selector)
	{
		List<WebElement> elements = chat(framework).findElements(By.cssSelector(selector));
		return elements.isEmpty() ? null : elements.get(0).getText();
	}

	private String life(String framework)
	{
		return text(framework, ".chat__life");
	}

	private String mountedAt(String framework)
	{
		return life(framework).split(" · ")[0];
	}

	/**
	 * Fails on errors in Chrome's console, a script the policy blocked for one.
	 */
	private void assertNoErrors()
	{
		if (browser != SeleniumBrowser.CHROME)
		{
			return;
		}
		List<LogEntry> errors = driver.manage().logs().get("browser").getAll().stream()
			.filter(entry -> entry.getLevel().intValue() >= java.util.logging.Level.SEVERE
				.intValue())
			.filter(entry -> !entry.getMessage().contains("/favicon.ico"))
			.toList();
		assertEquals(List.of(), errors, "errors in the console");
	}
}
